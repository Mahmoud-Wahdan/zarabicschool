import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { reserveCredit } from "../credits/reservation";
import { recordSessionEvent } from "../sessions/events";
import { prisma } from "../prisma";
import { enqueueSessionJobs } from "../notifications/session-jobs";
import { SchedulingValidationError, assertTeacherFree, resolveParticipants } from "./checks";
import { transferHold } from "../credits/makeup-hold";
import { makeupChainRoot, makeupChainSessions, makeupWindowFor, packageExpiredAt } from "./makeup";
import { evaluateRescheduleWindow } from "./reschedule-window";

export type ReplacementSessionInput = {
  academyId: string;
  actorId: string;
  actorRole: string;
  sourceSessionId: string;
  teacherId: string;
  subjectId: string;
  sessionType: "PRIVATE" | "GROUP";
  scheduledStart: Date;
  scheduledEnd: Date;
  timezone: string;
  zoomJoinUrl: string;
  zoomHostUrl?: string | null;
  studentIds: string[];
  assignmentOverrideReason?: string;
  /** B5-04 (Q5): Admin-only reason for starting past the chain's window. */
  windowOverrideReason?: string;
  /** B5-04 (A11): Admin/Supervisor approval to book a student who has no bookable credit (no reservation is made). */
  packageApprovalReason?: string;
};

/**
 * The ONE replacement-creation service (Phase 3 replacement rules, now shared):
 * resolves participants (with the audited assignment-override path), asserts the
 * teacher is free, releases the source-session reservations of the students included
 * in the replacement, creates the session linked via `replacement_for_session_id`,
 * and reserves a credit per replacement student — all inside the caller's
 * transaction (runSerializable at the call sites). No money moves.
 *
 * Batch 5 B5-04 (DECISIONS A1–A12, E2, E3): a replacement is a makeup.
 * - Window: it must start inside the window of its chain's root (Admin override with a reason; never a
 *   Supervisor); attempts never extend it.
 * - Chain integrity: per original session and student, one outstanding (SCHEDULED) attempt across the whole
 *   chain, and a new attempt is booked only from the latest one, so branches cannot form. The source row is
 *   locked first, so two concurrent bookings serialize.
 * - Entitlement: the lesson held on the source moves to the makeup on the same package (E2). If that
 *   package has expired by the makeup start, Admin or Supervisor must approve with a reason (E3). Without
 *   a held lesson, a normal reservation is required; there is no approval path that creates credit.
 */
export async function createReplacementSession(tx: Prisma.TransactionClient, input: ReplacementSessionInput) {
  if (input.sessionType === "PRIVATE" && input.studentIds.length !== 1) {
    throw new SchedulingValidationError("REPLACEMENT_STUDENT_MISMATCH", "Private sessions require exactly one student.");
  }
  const sourceRoster = await tx.sessionStudent.findMany({
    where: { sessionId: input.sourceSessionId, session: { academyId: input.academyId } },
    select: { studentId: true },
  });
  const sourceStudentIds = new Set(sourceRoster.map(({ studentId }) => studentId));
  if (!input.studentIds.every((studentId) => sourceStudentIds.has(studentId))) {
    throw new SchedulingValidationError(
      "REPLACEMENT_STUDENT_MISMATCH",
      "Each replacement student must belong to the original session.",
    );
  }
  const participants = await resolveParticipants(tx, {
    academyId: input.academyId,
    teacherId: input.teacherId,
    subjectId: input.subjectId,
    studentIds: input.studentIds,
    assignmentOverrideReason: input.assignmentOverrideReason,
  });
  await assertTeacherFree(tx, input.academyId, input.teacherId, input.scheduledStart, input.scheduledEnd);
  const replacementStudentIds = [...new Set(input.studentIds)];
  await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${input.sourceSessionId}::uuid FOR UPDATE`;
  const chain = await makeupChainSessions(tx, (await makeupChainRoot(tx, input.sourceSessionId)).id);
  const attempts = chain.filter((node) => node.replacementForSessionId !== null && node.status !== "CANCELLED");
  const outstandingIds = replacementStudentIds.filter((studentId) =>
    attempts.some((node) => node.status === "SCHEDULED" && node.studentIds.includes(studentId)),
  );
  if (outstandingIds.length) {
    throw new SchedulingValidationError(
      "MAKEUP_ALREADY_SCHEDULED",
      "A makeup for this absence is already scheduled for this student. Reschedule or cancel it instead.",
      outstandingIds,
    );
  }
  const branchIds = replacementStudentIds.filter((studentId) =>
    attempts.some((node) => node.replacementForSessionId === input.sourceSessionId && node.studentIds.includes(studentId)),
  );
  if (branchIds.length) {
    throw new SchedulingValidationError(
      "MAKEUP_NOT_LATEST_ATTEMPT",
      "A makeup was already booked from this session. Book the next makeup from the latest attempt.",
      branchIds,
    );
  }
  const window = await makeupWindowFor(tx, input.academyId, input.sourceSessionId);
  const windowDecision = evaluateRescheduleWindow({
    originalStart: window.originalStart,
    newStart: input.scheduledStart,
    timeZone: window.timeZone,
    role: input.actorRole,
    overrideReason: input.windowOverrideReason,
  });
  if (!windowDecision.ok) {
    throw new SchedulingValidationError(
      windowDecision.code,
      windowDecision.code === "RESCHEDULE_WINDOW_EXCEEDED"
        ? `The makeup starts after this session's makeup window (last day ${window.lastDay}, ${window.timeZone}). Only an Admin can override it.`
        : `The makeup starts after this session's makeup window (last day ${window.lastDay}, ${window.timeZone}). Enter an override reason.`,
      undefined,
      { windowLastDay: window.lastDay, timeZone: window.timeZone },
    );
  }
  const created = await tx.session.create({
    data: {
      academyId: input.academyId,
      teacherId: input.teacherId,
      subjectId: input.subjectId,
      sessionType: input.sessionType,
      scheduledStart: input.scheduledStart,
      scheduledEnd: input.scheduledEnd,
      durationMinutes: Math.round((input.scheduledEnd.getTime() - input.scheduledStart.getTime()) / 60000),
      timezone: input.timezone,
      zoomJoinUrl: input.zoomJoinUrl,
      zoomHostUrl: input.zoomHostUrl || null,
      assignmentOverriddenById: participants.overrodeAssignment ? input.actorId : null,
      assignmentOverrideReason: participants.overrodeAssignment ? input.assignmentOverrideReason ?? null : null,
      replacementForSessionId: input.sourceSessionId,
      createdById: input.actorId,
      students: { create: replacementStudentIds.map((studentId) => ({ studentId })) },
    },
    select: { id: true, replacementForSessionId: true },
  });
  const insufficientStudentIds: string[] = [];
  const expiredPackageStudentIds: string[] = [];
  let transferred = 0;
  for (const studentId of replacementStudentIds) {
    const held = await transferHold(tx, { academyId: input.academyId, fromSessionId: input.sourceSessionId, toSessionId: created.id, studentId });
    if (held) {
      transferred += 1;
      const subscription = await tx.subscription.findUniqueOrThrow({
        where: { id: held.subscriptionId },
        select: { packageType: true, status: true, periodEndsAt: true },
      });
      if (packageExpiredAt(subscription, input.scheduledStart)) expiredPackageStudentIds.push(studentId);
      continue;
    }
    if (!(await reserveCredit(tx, input.academyId, studentId, created.id, input.scheduledStart))) {
      insufficientStudentIds.push(studentId);
    }
  }
  if (insufficientStudentIds.length > 0) {
    throw new SchedulingValidationError(
      "INSUFFICIENT_SESSION_CREDIT",
      "One or more students do not have an available session credit.",
      insufficientStudentIds,
    );
  }
  if (expiredPackageStudentIds.length > 0 && !input.packageApprovalReason) {
    throw new SchedulingValidationError(
      "PACKAGE_EXPIRED_APPROVAL_REQUIRED",
      "The package that holds this makeup lesson has expired. Approve the makeup with a reason to use it.",
      expiredPackageStudentIds,
    );
  }
  const reasons = [
    windowDecision.overridden ? `Window override: ${input.windowOverrideReason}` : null,
    expiredPackageStudentIds.length > 0 ? `Expired package approval: ${input.packageApprovalReason}` : null,
  ].filter((reason): reason is string => !!reason);
  await recordSessionEvent(tx, {
    academyId: input.academyId,
    sessionId: input.sourceSessionId,
    eventType: "MAKEUP_LINKED",
    actor: { userId: input.actorId, role: input.actorRole },
    after: {
      rescheduleDeadline: window.deadline.toISOString(),
      deadlineOverridden: windowDecision.overridden,
      reservationStatus: transferred > 0 ? "TRANSFERRED" : "NEW",
      ...(expiredPackageStudentIds.length > 0 ? { evidence: "EXPIRED_PACKAGE_APPROVED" } : {}),
    },
    reason: reasons.length ? reasons.join(" | ") : undefined,
    refs: {
      makeupSessionId: created.id,
      originalSessionId: window.rootSessionId,
      ...(replacementStudentIds.length === 1 ? { studentId: replacementStudentIds[0] } : {}),
    },
  });
  await recordSessionEvent(tx, {
    academyId: input.academyId,
    sessionId: created.id,
    eventType: "CREATED",
    actor: { userId: input.actorId, role: input.actorRole },
    after: { scheduledStart: input.scheduledStart.toISOString(), scheduledEnd: input.scheduledEnd.toISOString(), teacherId: input.teacherId, subjectId: input.subjectId },
    refs: {
      originalSessionId: input.sourceSessionId,
      ...(replacementStudentIds.length === 1 ? { studentId: replacementStudentIds[0] } : {}),
    },
  });
  return created;
}

/**
 * Notification jobs for a freshly created replacement session (Phase 5 review F-12 —
 * replacements previously never got reminders). Called AFTER the scheduling
 * transaction commits; a failure here must never roll the replacement back.
 */
export async function enqueueReplacementJobs(replacementSessionId: string): Promise<void> {
  const session = await prisma.session.findFirst({
    where: { id: replacementSessionId },
    select: {
      id: true,
      academyId: true,
      scheduledStart: true,
      teacher: { select: { user: { select: { id: true } } } },
      students: { select: { student: { select: { userId: true, guardianId: true } } } },
    },
  });
  if (!session) return;
  const studentUserIds = session.students.map((entry) => entry.student.userId);
  const guardianProfileIds = [
    ...new Set(session.students.map((entry) => entry.student.guardianId).filter((id): id is string => id !== null)),
  ];
  const guardians = guardianProfileIds.length
    ? await prisma.guardian.findMany({ where: { id: { in: guardianProfileIds } }, select: { userId: true } })
    : [];
  await enqueueSessionJobs(
    prisma,
    session.academyId,
    session.id,
    session.scheduledStart,
    session.teacher.user.id,
    studentUserIds,
    guardians.map((guardian) => guardian.userId),
  );
}
