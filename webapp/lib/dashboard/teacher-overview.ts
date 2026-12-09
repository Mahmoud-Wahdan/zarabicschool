import "server-only";

import { prisma } from "../prisma";
import { sessionReportWindowOpen } from "../reports/deadlines";
import { validateZoomUrl } from "../validation/zoom-url";

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back a REJECTED report is listed on the home page (missing ones follow the 7-day window; the sessions page lists all). */
const REPORT_LOOKBACK_DAYS = 30;

const sessionSelect = {
  id: true,
  scheduledStart: true,
  scheduledEnd: true,
  status: true,
  sessionType: true,
  subject: { select: { nameAr: true, nameEn: true } },
  students: {
    select: {
      studentId: true,
      student: { select: { user: { select: { displayName: true } } } },
      trialSession: { select: { id: true } },
    },
  },
} as const;

/**
 * Teacher home (owner, 2026-10-31): the next session with its join button, the reports
 * still to write and the week's sessions. Scoped to this teacher only.
 */
export async function getTeacherNextSession(teacherId: string, now: Date) {
  return prisma.session.findFirst({
    where: { teacherId, status: "SCHEDULED", scheduledEnd: { gt: now } },
    orderBy: { scheduledStart: "asc" },
    select: sessionSelect,
  });
}

/**
 * The teacher's scheduled sessions in the next 7 days without a valid Zoom link. Only
 * Admin/Supervisor can set links, so the teacher sees these as a heads-up.
 */
export async function getTeacherSessionsMissingZoom(teacherId: string, now: Date) {
  const sessions = await prisma.session.findMany({
    where: { teacherId, status: "SCHEDULED", scheduledStart: { gte: now, lt: new Date(now.getTime() + 7 * DAY_MS) } },
    orderBy: { scheduledStart: "asc" },
    select: { id: true, scheduledStart: true, zoomJoinUrl: true, subject: { select: { nameAr: true, nameEn: true } } },
  });
  return sessions.filter((session) => !validateZoomUrl(session.zoomJoinUrl).ok);
}

export type ReportToWrite = {
  sessionId: string;
  studentId: string;
  studentName: string;
  subject: { nameAr: string; nameEn: string };
  scheduledStart: Date;
  state: "missing" | "rejected" | "reopened";
  rejectionReason: string | null;
};

/**
 * Ended sessions (not cancelled or missed) with no report for a roster student, or a
 * rejected one. A missing report is listed only while it can still be submitted (7-day
 * window, owner 2026-12-06); a rejected one is listed for 30 days (it stays correctable from the sessions page).
 */
export async function getTeacherReportsToWrite(teacherId: string, now: Date): Promise<ReportToWrite[]> {
  const sessions = await prisma.session.findMany({
    where: {
      teacherId,
      // An automatic MISSED (Batch 5 Q3) is still owed a report inside the window: submitting reconciles it.
      OR: [{ status: { in: ["SCHEDULED", "COMPLETED"] } }, { status: "MISSED", missedSource: "AUTO" }],
      scheduledEnd: { lte: now, gte: new Date(now.getTime() - REPORT_LOOKBACK_DAYS * DAY_MS) },
    },
    orderBy: { scheduledStart: "desc" },
    select: {
      ...sessionSelect,
      reports: {
        where: { teacherId, reportType: "SESSION_COMPLETION_REPORT" },
        select: { studentId: true, status: true, rejectionReason: true },
      },
    },
  });
  // Batch 5 (A8): a report reopened by staff is listed again until its new deadline.
  const reopened = new Set(
    (
      await prisma.sessionReportReopening.findMany({
        where: { teacherId, status: "APPROVED", deadline: { gt: now } },
        select: { sessionId: true, studentId: true },
      })
    ).map((row) => `${row.sessionId}:${row.studentId}`),
  );
  const items: ReportToWrite[] = [];
  for (const session of sessions) {
    const byStudent = new Map(session.reports.map((report) => [report.studentId, report]));
    for (const row of session.students) {
      const report = byStudent.get(row.studentId);
      // Batch 5 B5-07: a report reopened by staff for correction is listed like a rejected one.
      if (report && report.status !== "REJECTED" && report.status !== "REOPENED") continue;
      if (!report && !sessionReportWindowOpen(session.scheduledEnd, now) && !reopened.has(`${session.id}:${row.studentId}`)) continue;
      items.push({
        sessionId: session.id,
        studentId: row.studentId,
        studentName: row.student.user.displayName,
        subject: session.subject,
        scheduledStart: session.scheduledStart,
        state: report ? (report.status === "REOPENED" ? "reopened" : "rejected") : "missing",
        rejectionReason: report?.rejectionReason ?? null,
      });
    }
  }
  // Rejected first (they were already written once and need a fix), then oldest first.
  return items.sort((a, b) => (a.state === b.state ? a.scheduledStart.getTime() - b.scheduledStart.getTime() : a.state === "rejected" ? -1 : 1));
}
