import "server-only";

import { TEACHER_LATE_REMINDER_MINUTES } from "../config/lateness";
import { prisma } from "../prisma";

/**
 * "Needs attention now" for Supervisor and Admin homes (owner, 2026-12-06). Operational
 * only (CONTEXT §4): no invoice, payroll, price or rate field is loaded here.
 *
 * - trialRequests: Free Trial requests waiting to be scheduled.
 * - trialsUpcoming: scheduled trial lessons that have not happened yet.
 * - trialsNeedDecision: trial lessons whose outcome needs a staff decision (REVIEW_REQUIRED).
 * - lateUnstarted: running sessions that started at least TEACHER_LATE_REMINDER_MINUTES
 *   ago where the teacher never opened the link — the same rule as the WhatsApp T+3 nudge.
 */
export async function getOperationsQueues(academyId: string, now: Date) {
  const [trialRequests, trialsUpcoming, trialsNeedDecision, running] = await Promise.all([
    prisma.trialBookingRequest.count({ where: { status: "PENDING", entitlement: { academyId } } }),
    prisma.trialSession.count({
      where: { status: "SCHEDULED", sessionStudent: { session: { academyId, scheduledStart: { gte: now } } } },
    }),
    prisma.trialSession.count({ where: { status: "REVIEW_REQUIRED", sessionStudent: { session: { academyId } } } }),
    prisma.session.findMany({
      where: {
        academyId,
        status: "SCHEDULED",
        scheduledStart: { lte: new Date(now.getTime() - TEACHER_LATE_REMINDER_MINUTES * 60_000) },
        scheduledEnd: { gt: now },
      },
      orderBy: { scheduledStart: "asc" },
      select: {
        id: true,
        scheduledStart: true,
        teacher: { select: { userId: true, user: { select: { displayName: true } } } },
        subject: { select: { nameAr: true, nameEn: true } },
      },
    }),
  ]);
  const clicked = running.length
    ? new Set(
        (
          await prisma.sessionJoinClick.findMany({
            where: { OR: running.map((session) => ({ sessionId: session.id, userId: session.teacher.userId })) },
            select: { sessionId: true },
          })
        ).map((click) => click.sessionId),
      )
    : new Set<string>();
  const lateUnstarted = running
    .filter((session) => !clicked.has(session.id))
    .map((session) => ({ id: session.id, scheduledStart: session.scheduledStart, teacherName: session.teacher.user.displayName, subject: session.subject }));
  return { trialRequests, trialsUpcoming, trialsNeedDecision, lateUnstarted };
}

/** How far back an ended, unopened, unreported session stays on the follow-up list. */
export const UNATTENDED_LOOKBACK_HOURS = 48;
/** Report review policy (owner directive 2026-12-06 §4): 7 days from submission. */
const REVIEW_POLICY_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Staff follow-ups (owner, 2026-12-06), finance-free:
 * - unattended: sessions that ended in the last UNATTENDED_LOOKBACK_HOURS, still
 *   SCHEDULED, with no platform join by anyone and no report. This is the owner's
 *   "missed" definition, shown for a staff decision only — the status is never changed
 *   automatically (TD-TR-05; people can open Zoom without the platform link);
 * - reviewsOverdue: submitted session reports waiting longer than the 7-day policy.
 */
export async function getStaffFollowUps(academyId: string, now: Date) {
  const [sessions, reviewsOverdue] = await Promise.all([
    prisma.session.findMany({
      where: {
        academyId,
        status: "SCHEDULED",
        scheduledEnd: { gte: new Date(now.getTime() - UNATTENDED_LOOKBACK_HOURS * 3_600_000), lte: now },
        joinClicks: { none: {} },
        reports: { none: {} },
      },
      orderBy: { scheduledStart: "asc" },
      select: {
        id: true,
        scheduledStart: true,
        teacher: { select: { user: { select: { displayName: true } } } },
        subject: { select: { nameAr: true, nameEn: true } },
      },
    }),
    prisma.report.count({ where: { academyId, status: "SUBMITTED", submittedAt: { lt: new Date(now.getTime() - REVIEW_POLICY_MS) } } }),
  ]);
  return {
    unattended: sessions.map((session) => ({ id: session.id, scheduledStart: session.scheduledStart, teacherName: session.teacher.user.displayName, subject: session.subject })),
    reviewsOverdue,
  };
}
