import { NextResponse } from "next/server";

import { transferHold } from "../../../../lib/credits/makeup-hold";
import { requireApiRoles } from "../../../../lib/dal";
import { enqueueSessionJobs, regenerateSentSessionNotices } from "../../../../lib/notifications/session-jobs";
import { prisma } from "../../../../lib/prisma";
import { SchedulingValidationError, assertTeacherFree, resolveParticipants } from "../../../../lib/scheduling/checks";
import { getAcademyTimeZone } from "../../../../lib/scheduling/academy-timezone";
import { writeLinkAudit } from "../../../../lib/scheduling/link-audit";
import { firstRecordedStart } from "../../../../lib/scheduling/makeup";
import { evaluateRescheduleWindow, rescheduleWindowLastDay } from "../../../../lib/scheduling/reschedule-window";
import { recordSessionEvent } from "../../../../lib/sessions/events";
import { sessionUpdateEvents } from "../../../../lib/sessions/update-events";
import { sessionUpdateSchema } from "../../../../lib/validation/management";
import { validateZoomUrl, zoomUrlReasonMessages } from "../../../../lib/validation/zoom-url";
import { errorResponse, isUuidParam, requireSameOrigin } from "../../../../lib/request";

function zoomUrlErrorResponse(value: string) {
  const result = validateZoomUrl(value);
  if (result.ok) return null;
  return NextResponse.json(
    {
      error: {
        code: "INVALID_ZOOM_URL",
        message: `${zoomUrlReasonMessages[result.reason]} This is a format check only; it does not verify that the meeting exists.`,
      },
    },
    { status: 400 },
  );
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return errorResponse(400, "VALIDATION_ERROR", "Invalid identifier.");
  const parsed = sessionUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid session update.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  // The override reason is not a session column: it goes to the history event only.
  const { rescheduleOverrideReason, ...data } = parsed.data;
  if (data.zoomJoinUrl) {
    const zoomError = zoomUrlErrorResponse(data.zoomJoinUrl);
    if (zoomError) return zoomError;
  }
  if (data.zoomHostUrl) {
    const hostError = zoomUrlErrorResponse(data.zoomHostUrl);
    if (hostError) return hostError;
  }
  const existing = await prisma.session.findFirst({ where: { id, academyId: user.academyId }, select: { id: true, teacherId: true, subjectId: true, status: true, scheduledStart: true, scheduledEnd: true, zoomJoinUrl: true, zoomHostUrl: true, replacementForSessionId: true } });
  if (!existing) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Session not found." } }, { status: 404 });
  if (existing.status === "COMPLETED" || existing.status === "MISSED") {
    return NextResponse.json({ error: { code: "CONFLICT", message: "Completed or missed sessions are immutable." } }, { status: 409 });
  }
  if (existing.status === "CANCELLED" && data.status && data.status !== "CANCELLED") {
    return NextResponse.json({ error: { code: "CONFLICT", message: "Cancelled sessions cannot be reopened." } }, { status: 409 });
  }
  if (data.status && data.status !== existing.status && data.status !== "CANCELLED") {
    return NextResponse.json({ error: { code: "CONFLICT", message: "Only cancellation is supported by this session update." } }, { status: 409 });
  }
  const start = data.scheduledStart ? new Date(data.scheduledStart) : existing.scheduledStart;
  const end = data.scheduledEnd ? new Date(data.scheduledEnd) : existing.scheduledEnd;
  if (end <= start) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Session end must be after its start." } }, { status: 400 });
  const isCancellationTransition = data.status === "CANCELLED" && existing.status !== "CANCELLED";
  const isTimeChange = !isCancellationTransition
    && (start.getTime() !== existing.scheduledStart.getTime() || end.getTime() !== existing.scheduledEnd.getTime());
  const nextTeacherId = data.teacherId ?? existing.teacherId;
  const nextSubjectId = data.subjectId ?? existing.subjectId;
  const isAssignmentChange = nextTeacherId !== existing.teacherId || nextSubjectId !== existing.subjectId;
  const isScheduleChange = !isCancellationTransition && (isTimeChange || isAssignmentChange);
  const isStartChange = isTimeChange && start.getTime() !== existing.scheduledStart.getTime();
  // Phase 4: link changes through the general update get the same audit entry as the
  // dedicated link endpoint — computed before the transaction so it can be written atomically.
  const nextHostUrl = data.zoomHostUrl === "" ? null : data.zoomHostUrl ?? existing.zoomHostUrl;
  const nextJoinUrl = data.zoomJoinUrl ?? existing.zoomJoinUrl;
  const joinUrlChanged = data.zoomJoinUrl !== undefined && nextJoinUrl !== existing.zoomJoinUrl;
  const hostUrlChanged = data.zoomHostUrl !== undefined && nextHostUrl !== existing.zoomHostUrl;
  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
    // Batch 5 B5-01: every decision below and the history's "before" snapshot come from `existing`, read
    // before this transaction. Lock the row and refuse if it changed since, so history never records a
    // stale "before" and two concurrent edits cannot both apply against the same original.
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${id}::uuid FOR UPDATE`;
    const locked = await tx.session.findUnique({ where: { id }, select: { teacherId: true, subjectId: true, status: true, scheduledStart: true, scheduledEnd: true, zoomJoinUrl: true, zoomHostUrl: true, originalScheduledStart: true } });
    if (
      !locked ||
      locked.status !== existing.status ||
      locked.teacherId !== existing.teacherId ||
      locked.subjectId !== existing.subjectId ||
      locked.scheduledStart.getTime() !== existing.scheduledStart.getTime() ||
      locked.scheduledEnd.getTime() !== existing.scheduledEnd.getTime() ||
      locked.zoomJoinUrl !== existing.zoomJoinUrl ||
      locked.zoomHostUrl !== existing.zoomHostUrl
    ) {
      throw new SessionStateConflict("SESSION_CHANGED", "This session was changed by someone else. Reload it and try again.");
    }
    if (isCancellationTransition) {
      // A2 reverse direction (review 2026-10-26): lock the session row, then refuse
      // to cancel a session that already has a settled (APPROVED) report — its
      // teacher credit/deduction exist, and a CANCELLED session must never carry
      // money. The approval path share-locks the same row, so the two serialize.
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${id}::uuid FOR UPDATE`;
      const fresh = await tx.session.findUnique({ where: { id }, select: { status: true } });
      if (fresh?.status === "COMPLETED" || fresh?.status === "MISSED") throw new SessionStateConflict("CONFLICT", "Completed or missed sessions are immutable.");
      const settled = await tx.report.count({ where: { sessionId: id, OR: [{ status: "APPROVED" }, { settledAt: { not: null } }] } });
      if (settled > 0) {
        throw new SessionStateConflict("SESSION_HAS_SETTLED_REPORTS", "This session has an approved report, so it cannot be cancelled. Use the Admin reversal instead.");
      }
    }
    if (isScheduleChange) {
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${id}::uuid FOR UPDATE`;
      const fresh = await tx.session.findUnique({ where: { id }, select: { status: true } });
      if (fresh?.status !== "SCHEDULED") {
        throw new SessionStateConflict("CONFLICT", "Only scheduled sessions can be rescheduled or reassigned.");
      }
      const reported = await tx.report.count({ where: { sessionId: id, status: { in: ["SUBMITTED", "APPROVED", "REJECTED", "ARCHIVED"] } } });
      if (reported > 0) {
        throw new SessionStateConflict("SESSION_HAS_REPORTS", "This session already has a teacher report, so its schedule or teacher cannot change.");
      }
      if (isAssignmentChange) {
        const trialSession = await tx.trialSession.findFirst({
          where: { sessionStudent: { sessionId: id } },
          select: { id: true },
        });
        if (!trialSession) {
          throw new SessionStateConflict("TRIAL_SESSION_REQUIRED", "Teacher reassignment through this action is available only for trial sessions.");
        }
        const participants = await tx.sessionStudent.findMany({
          where: { sessionId: id },
          select: { studentId: true },
        });
        if (!participants.length) {
          throw new SessionStateConflict("SESSION_STUDENTS_REQUIRED", "The trial session has no students to validate.");
        }
        await resolveParticipants(tx, {
          academyId: user.academyId,
          teacherId: nextTeacherId,
          subjectId: nextSubjectId,
          studentIds: participants.map((participant) => participant.studentId),
          assignmentOverrideReason: data.assignmentOverrideReason,
        });
      }
      await assertTeacherFree(tx, user.academyId, nextTeacherId, start, end, { excludeSessionId: id });
    }
    // Batch 5 B5-02 (Q5): a new start must stay within one calendar month of the ORIGINAL start, in the
    // academy time zone. The anchor is stored on the first move, so repeats never extend the window.
    let rescheduleWindow: { originalScheduledStart: Date; deadline: Date; overridden: boolean; overrideReason?: string } | undefined;
    if (isStartChange) {
      const originalScheduledStart = locked.originalScheduledStart ?? await firstRecordedStart(tx, id) ?? existing.scheduledStart;
      const academyTimeZone = await getAcademyTimeZone(user.academyId, tx);
      const decision = evaluateRescheduleWindow({
        originalStart: originalScheduledStart,
        newStart: start,
        timeZone: academyTimeZone,
        role: user.role,
        overrideReason: rescheduleOverrideReason,
      });
      if (!decision.ok) {
        throw new SessionStateConflict(
          decision.code,
          decision.code === "RESCHEDULE_WINDOW_EXCEEDED"
            ? `The new start is past this session's reschedule window (${decision.deadline.toISOString()}). Only an Admin can override it.`
            : `The new start is past this session's reschedule window (${decision.deadline.toISOString()}). Enter an override reason.`,
          // The academy-local last allowed day, so every client can show a localized message.
          { windowLastDay: rescheduleWindowLastDay(originalScheduledStart, academyTimeZone), timeZone: academyTimeZone },
        );
      }
      rescheduleWindow = { originalScheduledStart, deadline: decision.deadline, overridden: decision.overridden, overrideReason: rescheduleOverrideReason };
    }
    const next = await tx.session.update({
      where: { id },
      data: {
        ...data,
        teacherId: nextTeacherId,
        subjectId: nextSubjectId,
        assignmentOverriddenById: isAssignmentChange
          ? data.assignmentOverrideReason ? user.id : null
          : undefined,
        assignmentOverrideReason: isAssignmentChange ? data.assignmentOverrideReason ?? null : undefined,
        scheduledStart: start,
        scheduledEnd: end,
        originalScheduledStart: rescheduleWindow && !locked.originalScheduledStart ? rescheduleWindow.originalScheduledStart : undefined,
        durationMinutes: Math.round((end.getTime() - start.getTime()) / 60000),
        zoomHostUrl: data.zoomHostUrl === "" ? null : data.zoomHostUrl,
        cancellationReason: data.cancellationReason === "" ? null : data.cancellationReason,
        cancelledById: isCancellationTransition ? user.id : undefined,
      },
    });
    if (joinUrlChanged || hostUrlChanged) {
      // Audit entry WITHOUT the link value.
      await writeLinkAudit(tx, {
        academyId: user.academyId,
        changedById: user.id,
        source: "SESSION",
        joinUrlChanged,
        hostUrlChanged,
        sessionId: id,
      });
    }
    // Batch 5 B5-01: session history, committed with the change it records.
    for (const event of sessionUpdateEvents({
      academyId: user.academyId,
      sessionId: id,
      actor: { userId: user.id, role: user.role },
      existing,
      next: { scheduledStart: start, scheduledEnd: end, teacherId: nextTeacherId, subjectId: nextSubjectId },
      cancelled: isCancellationTransition,
      cancellationReason: data.cancellationReason,
      assignmentOverrideReason: data.assignmentOverrideReason,
      rescheduleWindow,
      joinUrlChanged,
      hostUrlChanged,
    })) {
      await recordSessionEvent(tx, event);
    }
    if (isCancellationTransition) {
      // Batch 5 E2: a cancelled makeup hands its held lesson back to the session it replaced, so the
      // protected entitlement survives; any other cancellation releases as before.
      if (existing.replacementForSessionId) {
        const held = await tx.sessionReservation.findMany({ where: { sessionId: id, status: "RESERVED" }, select: { studentId: true } });
        for (const { studentId } of held) {
          await transferHold(tx, { academyId: user.academyId, fromSessionId: id, toSessionId: existing.replacementForSessionId, studentId });
        }
      }
      await tx.sessionReservation.updateMany({
        where: { sessionId: id, status: "RESERVED" },
        data: { status: "RELEASED", releasedAt: new Date() },
      });
      const trialSessions = await tx.trialSession.findMany({
        where: { sessionStudent: { sessionId: id } },
        select: { id: true, entitlementId: true },
      });
      for (const trialSession of trialSessions) {
        await tx.trialSession.update({
          where: { id: trialSession.id },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        await tx.trialEntitlement.update({
          where: { id: trialSession.entitlementId },
          data: { status: "AVAILABLE" },
        });
        await tx.trialEvent.create({
          data: {
            entitlementId: trialSession.entitlementId,
            actorUserId: user.id,
            eventType: "SESSION_CANCELLED",
            trialSessionId: trialSession.id,
            reason: data.cancellationReason ?? null,
          },
        });
      }
      await tx.notificationJob.updateMany({
        where: { sessionId: id, status: { in: ["PENDING", "PROCESSING"] } },
        data: { status: "CANCELLED" },
      });
    }
    if (data.scheduledStart && !isCancellationTransition && existing.status === "SCHEDULED") {
      const deltaMs = start.getTime() - existing.scheduledStart.getTime();
      if (deltaMs !== 0) {
        const trialSessions = await tx.trialSession.findMany({
          where: { sessionStudent: { sessionId: id }, status: "SCHEDULED" },
          select: { id: true, entitlementId: true },
        });
        for (const trialSession of trialSessions) {
          await tx.trialEvent.create({
            data: {
              entitlementId: trialSession.entitlementId,
              actorUserId: user.id,
              eventType: "SESSION_RESCHEDULED",
              trialSessionId: trialSession.id,
            },
          });
        }
        const pendingJobs = await tx.notificationJob.findMany({
          where: { sessionId: id, status: "PENDING" },
          select: { id: true, scheduledFor: true },
        });
        for (const job of pendingJobs) {
          await tx.notificationJob.update({
            where: { id: job.id },
            data: { scheduledFor: new Date(job.scheduledFor.getTime() + deltaMs) },
            select: { id: true },
          });
        }
        // Notices already sent carried the old time: send them again for the new one.
        await regenerateSentSessionNotices(tx, { academyId: user.academyId, sessionId: id, newStart: start, now: new Date() });
      }
    }
    if (isAssignmentChange) {
      const recipients = await tx.session.findUniqueOrThrow({
        where: { id },
        select: {
          teacher: { select: { userId: true } },
          students: {
            select: {
              student: {
                select: {
                  userId: true,
                  guardian: { select: { userId: true } },
                },
              },
            },
          },
        },
      });
      const studentUserIds = recipients.students.map(({ student }) => student.userId);
      const guardianUserIds = recipients.students.flatMap(({ student }) => student.guardian ? [student.guardian.userId] : []);
      const recipientUserIds = [...new Set([recipients.teacher.userId, ...studentUserIds, ...guardianUserIds])];
      await tx.notificationJob.updateMany({
        where: {
          sessionId: id,
          kind: { in: ["SESSION_REMINDER", "SESSION_START"] },
          status: { in: ["PENDING", "PROCESSING"] },
          recipientUserId: { notIn: recipientUserIds },
        },
        data: { status: "CANCELLED" },
      });
      await enqueueSessionJobs(
        tx,
        user.academyId,
        id,
        start,
        recipients.teacher.userId,
        studentUserIds,
        guardianUserIds,
      );
    }
    return next;
    });
  } catch (cause) {
    if (cause instanceof SchedulingValidationError) {
      return NextResponse.json({ error: { code: cause.code, message: cause.message } }, { status: 409 });
    }
    if (cause instanceof SessionStateConflict) {
      return NextResponse.json({ error: { code: cause.code, message: cause.message, ...cause.details } }, { status: 409 });
    }
    throw cause;
  }
  return NextResponse.json({ data: updated });
}

class SessionStateConflict extends Error {
  constructor(readonly code: string, message: string, readonly details?: Record<string, string>) {
    super(message);
    this.name = "SessionStateConflict";
  }
}
