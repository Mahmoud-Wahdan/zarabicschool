import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { heldEntitlement, holdOn } from "../credits/makeup-hold";
import { prisma } from "../prisma";
import { lockSessionForReport } from "../reports/session-completion";
import {
  creditTeacherForSession,
  enqueueAdminFlag,
  fallbackSubscriptionId,
  groupAttendanceSummary,
} from "../reports/settlement-seam";
import { decideGroupPay, getGroupPayrollPolicy, proportionalAmountMinor } from "../payroll/group-policy";
import { creditAmountMinor, getRateForSession } from "../payroll/rates";
import { recordSessionEvent } from "../sessions/events";

/**
 * Attendance corrections (Batch 5 B5-03, owner directive 2026-12-08 evening, DECISIONS A3, A9).
 *
 * Admin and Supervisor may correct a student's settled attendance and record the teacher's attendance.
 * Every change is one ATTENDANCE_CORRECTED session event (previous state, new state, actor, time, reason,
 * related report and ledger ids) written in the same transaction as its effects. The money effects follow
 * the approved rules and are applied by the system, never chosen by the Supervisor:
 * - student corrected to absent: the lesson is given back (+1 ADMIN_ADJUSTMENT) and held for the makeup
 *   (Batch 5 E2); to present: the held lesson is consumed, or one is deducted, exactly once;
 * - teacher pay that becomes due is posted now (it lands in the next payroll; paid history is untouched);
 * - teacher pay that is no longer due raises PAYROLL_RECONCILIATION_REQUIRED for the Admin; nothing is
 *   deducted from the teacher automatically.
 * Responses carry no amounts, so a Supervisor never sees money.
 */
export type CorrectionActor = { id: string; role: string; academyId: string };

export class CorrectionError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "CorrectionError";
    this.code = code;
    this.status = status;
  }
}

export type CorrectionEffect = {
  /** Lessons given back (+1) or deducted (−1) for the student by this correction. */
  lessonsDelta: number;
  teacherPayPosted: boolean;
  reconciliationRequired: boolean;
  groupCompensationRequired: boolean;
};

// A REOPENED report (B5-07) was settled before it was reopened for correction.
const SETTLED_REPORT = ["APPROVED", "ARCHIVED", "REOPENED"] as const;

function assertStaff(actor: CorrectionActor) {
  if (actor.role !== "ADMIN" && actor.role !== "SUPERVISOR") {
    throw new CorrectionError("FORBIDDEN", "Only the Admin or the Supervisor can correct attendance.", 403);
  }
}

/** The student's lessons currently taken for this session (deductions and session-linked adjustments). */
async function sessionLessons(tx: Prisma.TransactionClient, sessionId: string, studentId: string) {
  const rows = await tx.subscriptionLedger.findMany({
    where: { sessionId, entryType: { in: ["SESSION_DEDUCTION", "ADMIN_ADJUSTMENT"] }, subscription: { studentId } },
    orderBy: { createdAt: "asc" },
    select: { id: true, entryType: true, sessionsDelta: true, subscriptionId: true },
  });
  return {
    net: rows.reduce((sum, row) => sum + row.sessionsDelta, 0),
    deduction: rows.find((row) => row.entryType === "SESSION_DEDUCTION") ?? null,
    lastSubscriptionId: rows.at(-1)?.subscriptionId ?? null,
  };
}

async function makeupExists(tx: Prisma.TransactionClient, sessionId: string, studentIds: string[]) {
  return (
    (await tx.session.count({
      where: { replacementForSessionId: sessionId, status: { not: "CANCELLED" }, students: { some: { studentId: { in: studentIds } } } },
    })) > 0
  );
}

async function flagNegativeBalance(tx: Prisma.TransactionClient, academyId: string, subscriptionId: string) {
  const total = await tx.subscriptionLedger.aggregate({ where: { subscriptionId }, _sum: { sessionsDelta: true } });
  if ((total._sum.sessionsDelta ?? 0) < 0) {
    await enqueueAdminFlag(tx, academyId, "BALANCE_NEGATIVE", `BALANCE_NEGATIVE:${subscriptionId}`);
  }
}

/**
 * Give the student's lesson back for this session, once, and hold it as the makeup entitlement (E2): the +1
 * restores the balance and the session's reservation is RESERVED again on the same package, so the lesson
 * is never free for other bookings. Returns the ledger row id, or null when nothing was taken.
 */
async function restoreLesson(tx: Prisma.TransactionClient, academyId: string, sessionId: string, studentId: string) {
  const lessons = await sessionLessons(tx, sessionId, studentId);
  if (lessons.net >= 0 || !lessons.lastSubscriptionId) return null;
  const row = await tx.subscriptionLedger.create({
    data: { academyId, subscriptionId: lessons.lastSubscriptionId, sessionId, entryType: "ADMIN_ADJUSTMENT", sessionsDelta: 1 },
    select: { id: true },
  });
  await holdOn(tx, { academyId, sessionId, studentId, subscriptionId: lessons.lastSubscriptionId });
  return row.id;
}

/** Deduct the student's lesson for this session, once (A9). Returns the ledger row id, or null. */
async function deductLesson(
  tx: Prisma.TransactionClient,
  input: { academyId: string; sessionId: string; studentId: string; sessionStart: Date; reportId: string | null },
) {
  const lessons = await sessionLessons(tx, input.sessionId, input.studentId);
  if (lessons.net < 0) return null;
  // A held makeup entitlement (E2) is the lesson to take: consume it and deduct from its package.
  const held = await heldEntitlement(tx, input.sessionId, input.studentId);
  if (held) await tx.sessionReservation.update({ where: { id: held.reservationId }, data: { status: "CONSUMED" } });
  const subscriptionId =
    held?.subscriptionId ??
    lessons.deduction?.subscriptionId ??
    (await fallbackSubscriptionId(tx, { academyId: input.academyId, studentId: input.studentId }, input.sessionStart))?.id ??
    null;
  if (!subscriptionId) {
    await enqueueAdminFlag(tx, input.academyId, "SETTLED_WITHOUT_SUBSCRIPTION", `SETTLED_WITHOUT_SUBSCRIPTION:correction:${input.sessionId}:${input.studentId}`, {
      sessionId: input.sessionId,
    });
    return null;
  }
  // The first deduction of this session uses the report as its source (database trigger); a later one,
  // after a restore, is an adjustment because the (session, subscription) deduction already exists.
  const row = await tx.subscriptionLedger.create({
    data:
      !lessons.deduction && input.reportId
        ? { academyId: input.academyId, subscriptionId, sessionId: input.sessionId, reportId: input.reportId, entryType: "SESSION_DEDUCTION", sessionsDelta: -1 }
        : { academyId: input.academyId, subscriptionId, sessionId: input.sessionId, entryType: "ADMIN_ADJUSTMENT", sessionsDelta: -1 },
    select: { id: true },
  });
  await flagNegativeBalance(tx, input.academyId, subscriptionId);
  return row.id;
}

/**
 * Bring the teacher side in line with the session's current attendance (A1, A3, A6, A9). Extra pay is posted
 * now; pay that is no longer due is never reversed automatically.
 */
async function reconcileTeacherPay(
  tx: Prisma.TransactionClient,
  input: { academyId: string; sessionId: string; preferredReportId: string | null },
): Promise<Pick<CorrectionEffect, "teacherPayPosted" | "reconciliationRequired" | "groupCompensationRequired"> & { payrollLedgerId: string | null }> {
  const session = await tx.session.findUniqueOrThrow({
    where: { id: input.sessionId },
    select: { sessionType: true, teacherAttendance: true, students: { select: { attendanceStatus: true } } },
  });
  const credit = await tx.payrollLedger.findFirst({ where: { sessionId: input.sessionId, entryType: "SESSION_CREDIT" }, select: { id: true, amountMinor: true } });
  const approvedReport = await tx.report.findFirst({
    where: { sessionId: input.sessionId, reportType: "SESSION_COMPLETION_REPORT", status: { in: [...SETTLED_REPORT] } },
    orderBy: { approvedAt: "asc" },
    select: { id: true },
  });
  let due: "PAY" | "NONE" | "MANUAL";
  // Batch 5 D5: a group follows the academy's group payroll policy (same decision as the settlement).
  let share: { attended: number; total: number } | undefined;
  if (session.teacherAttendance === "ABSENT" || !approvedReport) {
    due = "NONE";
  } else if (session.sessionType === "PRIVATE") {
    due = session.students.some((entry) => entry.attendanceStatus === "ATTENDED") ? "PAY" : "NONE";
  } else {
    const summary = await groupAttendanceSummary(tx, input.sessionId);
    const policy = await getGroupPayrollPolicy(tx, input.academyId);
    const decision = decideGroupPay(policy, summary);
    due = decision.kind === "NONE" ? "NONE" : decision.kind === "MANUAL" ? "MANUAL" : "PAY";
    // Under PROPORTIONAL a full attendance is a 100% share, so an earlier partial credit is also compared.
    if (decision.kind === "PROPORTIONAL") share = { attended: decision.attended, total: decision.total };
    else if (policy === "PROPORTIONAL" && decision.kind === "FULL") share = { attended: summary.total, total: summary.total };
  }
  const result = { teacherPayPosted: false, reconciliationRequired: false, groupCompensationRequired: false, payrollLedgerId: null as string | null };
  if (due === "PAY" && !credit) {
    const reportId = input.preferredReportId ?? approvedReport!.id;
    result.teacherPayPosted = await creditTeacherForSession(tx, { academyId: input.academyId, sessionId: input.sessionId, reportId, share });
    // A proportional share that rounds to nothing cannot be a credit: the Admin decides it, as in the settlement.
    if (!result.teacherPayPosted && share) {
      result.groupCompensationRequired = true;
      await enqueueAdminFlag(tx, input.academyId, "GROUP_PARTIAL_ATTENDANCE", `GROUP_PARTIAL_ATTENDANCE:${input.sessionId}`, { sessionId: input.sessionId });
    }
    result.payrollLedgerId = (await tx.payrollLedger.findFirst({ where: { sessionId: input.sessionId, entryType: "SESSION_CREDIT" }, select: { id: true } }))?.id ?? null;
  } else if (credit && (due !== "PAY" || (share && (await proportionalShareChanged(tx, input.sessionId, credit.amountMinor, share))))) {
    // An existing credit is never edited (A9): a credit that no longer matches the policy's outcome —
    // not payable any more, or a proportional share that changed with the correction — goes to the Admin.
    result.reconciliationRequired = true;
    result.payrollLedgerId = credit.id;
    await enqueueAdminFlag(tx, input.academyId, "PAYROLL_RECONCILIATION_REQUIRED", `PAYROLL_RECONCILIATION_REQUIRED:${input.sessionId}:${Date.now()}`, {
      sessionId: input.sessionId,
    });
  } else if (due === "MANUAL") {
    result.groupCompensationRequired = true;
    await enqueueAdminFlag(tx, input.academyId, "GROUP_PARTIAL_ATTENDANCE", `GROUP_PARTIAL_ATTENDANCE:${input.sessionId}`, { sessionId: input.sessionId });
  }
  return result;
}

/** Correct a student's attendance after it was settled by an approved report or a staff resolution (A9). */
export async function correctStudentAttendance(
  actor: CorrectionActor,
  input: { sessionId: string; studentId: string; outcome: "ATTENDED" | "STUDENT_ABSENT"; reason: string },
  now = new Date(),
): Promise<CorrectionEffect> {
  assertStaff(actor);
  return prisma.$transaction(
    async (tx) => {
      await lockSessionForReport(tx, input.sessionId);
      const session = await tx.session.findFirst({
        where: { id: input.sessionId, academyId: actor.academyId },
        select: {
          id: true,
          status: true,
          scheduledStart: true,
          scheduledEnd: true,
          students: { where: { studentId: input.studentId }, select: { attendanceStatus: true, trialSession: { select: { id: true } } } },
        },
      });
      const entry = session?.students[0];
      if (!session || !entry) throw new CorrectionError("NOT_FOUND", "Session or roster student not found.", 404);
      if (session.status === "CANCELLED" || session.status === "MISSED") {
        throw new CorrectionError("SESSION_NOT_CORRECTABLE", `The session is ${session.status}; there is no attendance to correct.`, 409);
      }
      if (session.scheduledEnd.getTime() > now.getTime()) throw new CorrectionError("SESSION_NOT_ENDED", "Attendance can be corrected after the scheduled end.", 409);
      if (entry.trialSession) throw new CorrectionError("TRIAL_SESSION", "Free Trial outcomes are managed from Free Trial management.", 409);
      if (entry.attendanceStatus === input.outcome) throw new CorrectionError("NO_CHANGE", "The attendance already has this value.", 409);
      const [report, resolution] = await Promise.all([
        tx.report.findFirst({
          where: { sessionId: input.sessionId, studentId: input.studentId, reportType: "SESSION_COMPLETION_REPORT", status: { in: [...SETTLED_REPORT] } },
          select: { id: true },
        }),
        tx.attendanceResolution.findUnique({ where: { sessionId_studentId: { sessionId: input.sessionId, studentId: input.studentId } }, select: { id: true } }),
      ]);
      if (entry.attendanceStatus === "PENDING" || (!report && !resolution)) {
        throw new CorrectionError("NOT_SETTLED", "This attendance is not settled yet. Review the teacher's report or record the attendance instead.", 409);
      }
      if (await makeupExists(tx, input.sessionId, [input.studentId])) {
        throw new CorrectionError("MAKEUP_EXISTS", "A makeup was booked for this absence. Cancel the makeup before correcting the attendance.", 409);
      }

      const ledgerId =
        input.outcome === "STUDENT_ABSENT"
          ? await restoreLesson(tx, actor.academyId, input.sessionId, input.studentId)
          : await deductLesson(tx, { academyId: actor.academyId, sessionId: input.sessionId, studentId: input.studentId, sessionStart: session.scheduledStart, reportId: report?.id ?? null });
      await tx.sessionStudent.update({
        where: { sessionId_studentId: { sessionId: input.sessionId, studentId: input.studentId } },
        data: { attendanceStatus: input.outcome },
      });
      const teacher = await reconcileTeacherPay(tx, { academyId: actor.academyId, sessionId: input.sessionId, preferredReportId: report?.id ?? null });
      const lessonsDelta = ledgerId ? (input.outcome === "STUDENT_ABSENT" ? 1 : -1) : 0;
      await recordSessionEvent(tx, {
        academyId: actor.academyId,
        sessionId: input.sessionId,
        eventType: "ATTENDANCE_CORRECTED",
        actor: { userId: actor.id, role: actor.role },
        before: { studentAttendance: entry.attendanceStatus },
        after: { studentAttendance: input.outcome },
        reason: input.reason.trim(),
        refs: {
          studentId: input.studentId,
          reportId: report?.id ?? null,
          subscriptionLedgerId: ledgerId,
          payrollLedgerId: teacher.payrollLedgerId,
          lessonsDelta,
        },
      });
      return {
        lessonsDelta,
        teacherPayPosted: teacher.teacherPayPosted,
        reconciliationRequired: teacher.reconciliationRequired,
        groupCompensationRequired: teacher.groupCompensationRequired,
      };
    },
    { maxWait: 15_000, timeout: 30_000 },
  );
}

/**
 * Record the teacher's attendance for an ended session (A3). ABSENT makes the session MISSED
 * (missed_source TEACHER_ABSENT): reservations stay held as the makeup entitlement (E2), any lesson already
 * taken is given back and held, and teacher pay already posted goes to Admin reconciliation.
 * PRESENT after ABSENT reverses that while no makeup and no approved report exist.
 */
export async function setTeacherAttendance(
  actor: CorrectionActor,
  input: { sessionId: string; status: "PRESENT" | "ABSENT"; reason: string },
  now = new Date(),
): Promise<CorrectionEffect> {
  assertStaff(actor);
  return prisma.$transaction(
    async (tx) => {
      await lockSessionForReport(tx, input.sessionId);
      const session = await tx.session.findFirst({
        where: { id: input.sessionId, academyId: actor.academyId },
        select: {
          id: true,
          status: true,
          missedSource: true,
          teacherAttendance: true,
          scheduledEnd: true,
          students: { select: { studentId: true, trialSession: { select: { id: true } } } },
        },
      });
      if (!session) throw new CorrectionError("NOT_FOUND", "Session not found.", 404);
      if (session.status === "CANCELLED") throw new CorrectionError("SESSION_NOT_CORRECTABLE", "The session was cancelled.", 409);
      if (session.scheduledEnd.getTime() > now.getTime()) throw new CorrectionError("SESSION_NOT_ENDED", "Attendance can be recorded after the scheduled end.", 409);
      if (session.students.some((entry) => entry.trialSession)) {
        throw new CorrectionError("TRIAL_SESSION", "Free Trial outcomes are managed from Free Trial management.", 409);
      }
      const studentIds = session.students.map((entry) => entry.studentId);
      const actorRef = { userId: actor.id, role: actor.role };
      const effect: CorrectionEffect = { lessonsDelta: 0, teacherPayPosted: false, reconciliationRequired: false, groupCompensationRequired: false };

      if (input.status === "ABSENT") {
        if (session.teacherAttendance === "ABSENT") throw new CorrectionError("NO_CHANGE", "The teacher is already recorded absent.", 409);
        const pending = await tx.report.count({ where: { sessionId: input.sessionId, status: "SUBMITTED" } });
        if (pending > 0) throw new CorrectionError("REPORT_PENDING_REVIEW", "A submitted report is waiting for review. Reject it first, then record the teacher's absence.", 409);
        if (await makeupExists(tx, input.sessionId, studentIds)) {
          throw new CorrectionError("MAKEUP_EXISTS", "A makeup was already booked for this session.", 409);
        }
        // Held reservations stay RESERVED: they are the students' makeup entitlements (Batch 5 E2).
        for (const studentId of studentIds) {
          if (await restoreLesson(tx, actor.academyId, input.sessionId, studentId)) effect.lessonsDelta += 1;
        }
        await tx.session.update({
          where: { id: input.sessionId },
          data: { teacherAttendance: "ABSENT", status: "MISSED", missedSource: "TEACHER_ABSENT" },
        });
        await tx.notificationJob.updateMany({
          where: { sessionId: input.sessionId, status: { in: ["PENDING", "PROCESSING"] } },
          data: { status: "CANCELLED" },
        });
        const teacher = await reconcileTeacherPay(tx, { academyId: actor.academyId, sessionId: input.sessionId, preferredReportId: null });
        effect.reconciliationRequired = teacher.reconciliationRequired;
        await recordSessionEvent(tx, {
          academyId: actor.academyId,
          sessionId: input.sessionId,
          eventType: "ATTENDANCE_CORRECTED",
          actor: actorRef,
          before: { teacherAttendance: session.teacherAttendance ?? null },
          after: { teacherAttendance: "ABSENT" },
          reason: input.reason.trim(),
          refs: { payrollLedgerId: teacher.payrollLedgerId, lessonsDelta: effect.lessonsDelta },
        });
        if (session.status !== "MISSED") {
          await recordSessionEvent(tx, {
            academyId: actor.academyId,
            sessionId: input.sessionId,
            eventType: "MARKED_MISSED",
            actor: actorRef,
            before: { status: session.status },
            after: { status: "MISSED" },
            reason: input.reason.trim(),
          });
        }
        return effect;
      }

      if (session.teacherAttendance === "PRESENT") throw new CorrectionError("NO_CHANGE", "The teacher is already recorded present.", 409);
      const revertMissed = session.status === "MISSED" && session.missedSource === "TEACHER_ABSENT";
      if (revertMissed) {
        if (await makeupExists(tx, input.sessionId, studentIds)) {
          throw new CorrectionError("MAKEUP_EXISTS", "A makeup was already booked for this session. Cancel it before reversing the teacher's absence.", 409);
        }
        const approved = await tx.report.count({ where: { sessionId: input.sessionId, status: { in: [...SETTLED_REPORT] } } });
        if (approved > 0) {
          throw new CorrectionError("SESSION_HAS_SETTLED_REPORTS", "This session has approved reports. Ask the Admin to reconcile it.", 409);
        }
      }
      await tx.session.update({
        where: { id: input.sessionId },
        data: revertMissed
          ? { teacherAttendance: "PRESENT", status: "SCHEDULED", missedSource: null }
          : { teacherAttendance: "PRESENT" },
      });
      await recordSessionEvent(tx, {
        academyId: actor.academyId,
        sessionId: input.sessionId,
        eventType: "ATTENDANCE_CORRECTED",
        actor: actorRef,
        before: { teacherAttendance: session.teacherAttendance ?? null },
        after: { teacherAttendance: "PRESENT" },
        reason: input.reason.trim(),
      });
      if (revertMissed) {
        await recordSessionEvent(tx, {
          academyId: actor.academyId,
          sessionId: input.sessionId,
          eventType: "MISSED_RECONCILED",
          actor: actorRef,
          before: { status: "MISSED" },
          after: { status: "SCHEDULED" },
          reason: input.reason.trim(),
        });
      }
      return effect;
    },
    { maxWait: 15_000, timeout: 30_000 },
  );
}

/** Whether a PROPORTIONAL credit's amount differs from the share after a correction (same rate and rounding). */
async function proportionalShareChanged(
  tx: Prisma.TransactionClient,
  sessionId: string,
  creditedMinor: number,
  share: { attended: number; total: number },
): Promise<boolean> {
  const session = await tx.session.findUniqueOrThrow({ where: { id: sessionId }, select: { academyId: true, scheduledStart: true, durationMinutes: true, teacherId: true } });
  const rate = await getRateForSession(tx, session.academyId, session.teacherId, session.scheduledStart);
  return proportionalAmountMinor(creditAmountMinor(session.durationMinutes, rate.hourlyRateMinor), share.attended, share.total) !== creditedMinor;
}
