import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../prisma";
import { recordSessionEvent } from "../sessions/events";
import { sessionReportWindowOpen } from "./deadlines";

/**
 * Report reopening (Batch 5 B5-07, owner Q6 and directive 2026-12-08 evening A8). When a session report's
 * 7-day first-submission window has passed, the teacher may ask to submit it late; Admin or Supervisor
 * approves (7 more days from the decision) or declines, with history. Reopening never settles anything:
 * the late report goes through the normal review, and its approval pays the teacher once and never
 * deducts the student twice (the settlement seam skips the student side after a staff resolution).
 */
export const REOPENING_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export class ReopeningError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "ReopeningError";
    this.code = code;
    this.status = status;
  }
}

type Db = Pick<Prisma.TransactionClient, "sessionReportReopening">;

/** The approved reopening deadline still running for (session, student), if any. */
export async function activeReopeningDeadline(db: Db, sessionId: string, studentId: string, now: Date): Promise<Date | null> {
  const row = await db.sessionReportReopening.findFirst({
    where: { sessionId, studentId, status: "APPROVED", deadline: { gt: now } },
    orderBy: { deadline: "desc" },
    select: { deadline: true },
  });
  return row?.deadline ?? null;
}

/** Whether a first submission is open: the original 7-day window, or an approved reopening. */
export async function reportSubmissionOpen(db: Db, input: { sessionId: string; studentId: string; scheduledEnd: Date; now: Date }): Promise<boolean> {
  if (sessionReportWindowOpen(input.scheduledEnd, input.now)) return true;
  return (await activeReopeningDeadline(db, input.sessionId, input.studentId, input.now)) !== null;
}

async function notifyStaff(tx: Prisma.TransactionClient, academyId: string, sessionId: string, reopeningId: string) {
  const staff = await tx.user.findMany({
    where: { academyId, role: { in: ["ADMIN", "SUPERVISOR"] }, isActive: true },
    select: { id: true },
  });
  if (!staff.length) return;
  await tx.notificationJob.createMany({
    data: staff.map((user) => ({
      academyId,
      sessionId,
      recipientUserId: user.id,
      kind: "REPORT_REOPEN_REQUESTED",
      dedupKey: `REPORT_REOPEN_REQUESTED:${reopeningId}:${user.id}`,
      scheduledFor: new Date(),
    })),
    skipDuplicates: true,
  });
}

/** The assigned teacher asks to submit an expired session report (A8). */
export async function requestReportReopening(
  teacher: { userId: string; academyId: string },
  input: { sessionId: string; studentId: string; reason: string },
  now = new Date(),
) {
  return prisma.$transaction(async (tx) => {
    const entry = await tx.sessionStudent.findFirst({
      where: { sessionId: input.sessionId, studentId: input.studentId, session: { academyId: teacher.academyId, teacher: { userId: teacher.userId } } },
      select: { session: { select: { status: true, scheduledEnd: true, teacherId: true } } },
    });
    if (!entry) throw new ReopeningError("NOT_FOUND", "Assigned session student was not found.", 404);
    if (entry.session.status === "CANCELLED" || entry.session.status === "MISSED") {
      throw new ReopeningError("SESSION_NOT_REPORTABLE", "A report can only be submitted for a session that took place.", 409);
    }
    const report = await tx.report.findFirst({
      where: { sessionId: input.sessionId, studentId: input.studentId, reportType: "SESSION_COMPLETION_REPORT" },
      select: { id: true },
    });
    if (report) throw new ReopeningError("REPORT_EXISTS", "This report was already submitted.", 409);
    if (await reportSubmissionOpen(tx, { sessionId: input.sessionId, studentId: input.studentId, scheduledEnd: entry.session.scheduledEnd, now })) {
      throw new ReopeningError("WINDOW_OPEN", "The report can still be submitted; no reopening is needed.", 409);
    }
    const pending = await tx.sessionReportReopening.findFirst({
      where: { sessionId: input.sessionId, studentId: input.studentId, status: "PENDING" },
      select: { id: true },
    });
    if (pending) throw new ReopeningError("ALREADY_REQUESTED", "A reopening request is already waiting for review.", 409);
    const row = await tx.sessionReportReopening.create({
      data: {
        academyId: teacher.academyId,
        sessionId: input.sessionId,
        studentId: input.studentId,
        teacherId: entry.session.teacherId,
        requestedById: teacher.userId,
        reason: input.reason.trim(),
      },
      select: { id: true, status: true, createdAt: true },
    });
    await notifyStaff(tx, teacher.academyId, input.sessionId, row.id);
    return row;
  });
}

/** Admin or Supervisor approves (7 more days) or declines a reopening request, with history (Q6, A8). */
export async function decideReportReopening(
  actor: { id: string; role: string; academyId: string },
  input: { reopeningId: string; action: "APPROVE" | "REJECT"; reason?: string },
  now = new Date(),
) {
  if (actor.role !== "ADMIN" && actor.role !== "SUPERVISOR") {
    throw new ReopeningError("FORBIDDEN", "Only the Admin or the Supervisor can decide reopening requests.", 403);
  }
  if (input.action === "REJECT" && (input.reason?.trim().length ?? 0) < 2) {
    throw new ReopeningError("VALIDATION_ERROR", "A reason is required to decline.", 400);
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.sessionReportReopening.findFirst({
      where: { id: input.reopeningId, academyId: actor.academyId },
      select: { id: true, status: true, sessionId: true, studentId: true, requestedById: true },
    });
    if (!row) throw new ReopeningError("NOT_FOUND", "Reopening request not found.", 404);
    const deadline = new Date(now.getTime() + REOPENING_DAYS * DAY_MS);
    const approved = input.action === "APPROVE";
    // Conditional on PENDING: of two concurrent decisions exactly one applies.
    const claimed = await tx.sessionReportReopening.updateMany({
      where: { id: row.id, status: "PENDING" },
      data: {
        status: approved ? "APPROVED" : "REJECTED",
        decidedById: actor.id,
        decidedByRole: actor.role,
        decidedAt: now,
        decisionReason: input.reason?.trim() || null,
        deadline: approved ? deadline : null,
      },
    });
    if (claimed.count === 0) throw new ReopeningError("ALREADY_DECIDED", "This request was already decided.", 409);
    if (approved) {
      await recordSessionEvent(tx, {
        academyId: actor.academyId,
        sessionId: row.sessionId,
        eventType: "REPORT_REOPENED",
        actor: { userId: actor.id, role: actor.role },
        after: { reportDeadline: deadline.toISOString() },
        reason: input.reason?.trim() || undefined,
        refs: { studentId: row.studentId },
      });
    }
    await tx.notificationJob.createMany({
      data: [{
        academyId: actor.academyId,
        sessionId: row.sessionId,
        recipientUserId: row.requestedById,
        kind: approved ? "REPORT_REOPEN_APPROVED" : "REPORT_REOPEN_REJECTED",
        dedupKey: `REPORT_REOPEN_DECIDED:${row.id}`,
        scheduledFor: now,
      }],
      skipDuplicates: true,
    });
    return { id: row.id, status: approved ? "APPROVED" : "REJECTED", deadline: approved ? deadline : null };
  });
}
