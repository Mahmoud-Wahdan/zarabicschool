import "server-only";

import { prisma } from "../prisma";
import { lockSessionForReport } from "../reports/session-completion";
import { recordSessionEvent } from "../sessions/events";

/**
 * Automatic MISSED (Batch 5 B5-06, owner Q3, A4, E1). At the first worker run after a session's scheduled
 * end, a SCHEDULED session that nobody opened through the platform (no join click by the teacher or any
 * student), with no report and no recorded teacher attendance, becomes MISSED (missed_source AUTO).
 *
 * - Both absent: no deduction and no teacher pay; reservations stay RESERVED as the makeup entitlement (E2).
 * - Free Trials (E1): the trial session and its entitlement move to REVIEW_REQUIRED, the existing no-show
 *   review that staff close or extend; a SESSION_AUTO_MISSED trial event records it. No paid credit or pay.
 * - Reversible: a teacher report inside the window reconciles it (report route, MISSED_RECONCILED).
 * - Forward only with catch-up (Q16, gap fix): each academy's activation time is stored once in
 *   academy_settings on the first run. Sessions that ended before it are never touched; every session that
 *   ended after it is processed, however long the worker was offline, in batches per tick.
 * - Idempotent and concurrency-safe: each candidate is re-checked under the session row lock the report
 *   paths take, and the status change is conditional, so a rerun or a second worker changes nothing twice.
 */
export const AUTO_MISSED_ACTIVATION_KEY = "auto_missed_active_from";
const BATCH = 200;
const MAX_BATCHES_PER_TICK = 5;

/** The academy's activation time; written on first use (create-only, so the first writer wins). */
export async function autoMissedActivation(academyId: string, now: Date): Promise<Date> {
  const key = AUTO_MISSED_ACTIVATION_KEY;
  await prisma.academySetting.upsert({
    where: { academyId_key: { academyId, key } },
    create: { academyId, key, value: now.toISOString() },
    update: {},
  });
  const row = await prisma.academySetting.findUniqueOrThrow({ where: { academyId_key: { academyId, key } }, select: { value: true } });
  const parsed = typeof row.value === "string" ? new Date(row.value) : new Date(Number.NaN);
  return Number.isNaN(parsed.getTime()) ? now : parsed;
}

async function markOne(sessionId: string, now: Date): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    await lockSessionForReport(tx, sessionId);
    const session = await tx.session.findUnique({
      where: { id: sessionId },
      select: {
        academyId: true,
        status: true,
        teacherAttendance: true,
        scheduledEnd: true,
        _count: { select: { joinClicks: true, reports: true } },
      },
    });
    if (
      !session ||
      session.status !== "SCHEDULED" ||
      session.teacherAttendance !== null ||
      session.scheduledEnd.getTime() > now.getTime() ||
      session._count.joinClicks > 0 ||
      session._count.reports > 0
    ) {
      return false;
    }
    const changed = await tx.session.updateMany({ where: { id: sessionId, status: "SCHEDULED" }, data: { status: "MISSED", missedSource: "AUTO" } });
    if (changed.count !== 1) return false;
    await recordSessionEvent(tx, {
      academyId: session.academyId,
      sessionId,
      eventType: "AUTO_MISSED",
      actor: "SYSTEM",
      before: { status: "SCHEDULED" },
      after: { status: "MISSED" },
      refs: { evidence: "NO_JOIN_CLICK_NO_REPORT" },
    });
    // E1: a scheduled Free Trial on this session goes to the existing no-show review.
    const trials = await tx.trialSession.findMany({
      where: { sessionStudent: { sessionId }, status: "SCHEDULED" },
      select: { id: true, entitlementId: true },
    });
    for (const trial of trials) {
      await tx.trialSession.update({ where: { id: trial.id }, data: { status: "REVIEW_REQUIRED" } });
      await tx.trialEntitlement.updateMany({ where: { id: trial.entitlementId, status: "SCHEDULED" }, data: { status: "REVIEW_REQUIRED" } });
      await tx.trialEvent.create({
        data: { entitlementId: trial.entitlementId, actorUserId: null, eventType: "SESSION_AUTO_MISSED", trialSessionId: trial.id },
      });
    }
    return true;
  });
}

export async function processAutoMissedSessions(now = new Date(), academyId?: string): Promise<number> {
  const academies = academyId ? [{ id: academyId }] : await prisma.academy.findMany({ select: { id: true } });
  let marked = 0;
  for (const academy of academies) {
    const activeFrom = await autoMissedActivation(academy.id, now);
    for (let batch = 0; batch < MAX_BATCHES_PER_TICK; batch += 1) {
      const candidates = await prisma.session.findMany({
        where: {
          academyId: academy.id,
          status: "SCHEDULED",
          teacherAttendance: null,
          scheduledEnd: { lte: now, gte: activeFrom },
          joinClicks: { none: {} },
          reports: { none: {} },
        },
        orderBy: { scheduledEnd: "asc" },
        take: BATCH,
        select: { id: true },
      });
      let changedInBatch = 0;
      for (const candidate of candidates) {
        if (await markOne(candidate.id, now)) changedInBatch += 1;
      }
      marked += changedInBatch;
      // A short batch, or one where nothing could change, means there is nothing left this tick.
      if (candidates.length < BATCH || changedInBatch === 0) break;
    }
  }
  return marked;
}
