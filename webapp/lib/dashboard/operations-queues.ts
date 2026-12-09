import "server-only";

import { TEACHER_LATE_REMINDER_MINUTES } from "../config/lateness";
import { prisma } from "../prisma";
import { SESSION_REPORT_WINDOW_MS } from "../reports/deadlines";
import { getMakeupFollowUps } from "../scheduling/makeup";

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
 * Staff follow-ups (owner, 2026-12-06; Batch 5 2026-12-08), finance-free:
 * - unattended: sessions that ended in the last UNATTENDED_LOOKBACK_HOURS, still
 *   SCHEDULED, with no platform join by anyone and no report. Since Batch 5 (Q3) the worker
 *   marks most of them MISSED automatically; what stays here are the ones it skips
 *   (Free Trials, sessions with recorded teacher attendance);
 * - reviewsOverdue: submitted session reports waiting longer than the 7-day policy;
 * - makeups: absences that still need a makeup, with the ones past their window (A10, R11);
 * - reopenings: teacher requests to submit an expired report (A8), for Admin or Supervisor.
 */
export async function getStaffFollowUps(academyId: string, now: Date) {
  const [sessions, reviewsOverdue, makeups, reopenings] = await Promise.all([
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
    getMakeupFollowUps(academyId, now),
    prisma.sessionReportReopening.findMany({
      where: { academyId, status: "PENDING" },
      orderBy: { createdAt: "asc" },
      take: 50,
      select: {
        id: true,
        sessionId: true,
        createdAt: true,
        student: { select: { user: { select: { displayName: true } } } },
        teacher: { select: { user: { select: { displayName: true } } } },
      },
    }),
  ]);
  return {
    unattended: sessions.map((session) => ({ id: session.id, scheduledStart: session.scheduledStart, teacherName: session.teacher.user.displayName, subject: session.subject })),
    reviewsOverdue,
    makeups,
    reopenings: reopenings.map((row) => ({
      id: row.id,
      sessionId: row.sessionId,
      createdAt: row.createdAt,
      studentName: row.student.user.displayName,
      teacherName: row.teacher.user.displayName,
    })),
  };
}

/** How far back an expired report without a reopening request stays on the staff list. */
export const EXPIRED_REPORT_LOOKBACK_DAYS = 60;

/**
 * Batch 5 (R16, A8): roster students whose first report window closed with no report and no open or approved
 * reopening request — the teacher's pay is pending and staff may confirm attendance. Finance-free; Admin and
 * Supervisor. Free Trials are excluded (their own review queue).
 */
export async function getExpiredReportFollowUps(academyId: string, now: Date) {
  const windowClosedBefore = new Date(now.getTime() - SESSION_REPORT_WINDOW_MS);
  const sessions = await prisma.session.findMany({
    where: {
      academyId,
      scheduledEnd: { lt: windowClosedBefore, gte: new Date(now.getTime() - EXPIRED_REPORT_LOOKBACK_DAYS * 24 * 3_600_000) },
      OR: [{ status: { in: ["SCHEDULED", "COMPLETED"] } }, { status: "MISSED", missedSource: "AUTO" }],
    },
    orderBy: { scheduledStart: "asc" },
    take: 200,
    select: {
      id: true,
      scheduledStart: true,
      teacher: { select: { user: { select: { displayName: true } } } },
      subject: { select: { nameAr: true, nameEn: true } },
      students: { select: { studentId: true, attendanceStatus: true, trialSession: { select: { id: true } }, student: { select: { user: { select: { displayName: true } } } } } },
      reports: { where: { reportType: "SESSION_COMPLETION_REPORT" }, select: { studentId: true } },
      reportReopenings: { where: { OR: [{ status: "PENDING" }, { status: "APPROVED", deadline: { gt: now } }] }, select: { studentId: true } },
    },
  });
  return sessions.flatMap((session) => {
    const reported = new Set(session.reports.map((row) => row.studentId));
    const reopening = new Set(session.reportReopenings.map((row) => row.studentId));
    return session.students
      .filter((entry) => !entry.trialSession && entry.attendanceStatus !== "STUDENT_ABSENT" && !reported.has(entry.studentId) && !reopening.has(entry.studentId))
      .map((entry) => ({
        sessionId: session.id,
        studentId: entry.studentId,
        studentName: entry.student.user.displayName,
        teacherName: session.teacher.user.displayName,
        subject: session.subject,
        scheduledStart: session.scheduledStart,
        attendanceConfirmed: entry.attendanceStatus === "ATTENDED",
      }));
  });
}

/**
 * Batch 5 (A6, A9): Admin-only pay items raised for this Admin — partial group attendance needing manual
 * compensation, and attendance corrections needing payroll reconciliation — from the last 60 days, with the
 * session to open. Never loaded for a Supervisor.
 */
export async function getAdminPayItems(academyId: string, adminUserId: string, now: Date) {
  const jobs = await prisma.notificationJob.findMany({
    where: {
      academyId,
      recipientUserId: adminUserId,
      kind: { in: ["GROUP_PARTIAL_ATTENDANCE", "PAYROLL_RECONCILIATION_REQUIRED"] },
      createdAt: { gte: new Date(now.getTime() - 60 * 24 * 3_600_000) },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, kind: true, createdAt: true, payload: true },
  });
  return jobs.map((job) => {
    const sessionId = (job.payload as { sessionId?: unknown } | null)?.sessionId;
    return { id: job.id, kind: job.kind as "GROUP_PARTIAL_ATTENDANCE" | "PAYROLL_RECONCILIATION_REQUIRED", createdAt: job.createdAt, sessionId: typeof sessionId === "string" ? sessionId : null };
  });
}
