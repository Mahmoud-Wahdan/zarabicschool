import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../prisma";
import { SESSION_REPORT_WINDOW_MS } from "../reports/deadlines";
import { getAcademyTimeZone } from "../scheduling/academy-timezone";
import { formatDateTime } from "../schedules/display";
import { wallClockInputToUtc, zonedYmd } from "../schedules/recurrence";

/**
 * Consolidated missing-report reminder (Batch 5 B5-08, owner Q7 — replaces the digest 30 minutes after
 * the teacher's last session, owner directive 2026-12-06 §2):
 * - one job per teacher per academy-local date, due at REPORT_DIGEST_LOCAL_TIME (11:00 PM) in the academy's
 *   configured time zone (owner final directive D6, 2026-12-09 — supersedes the teacher's zone; session
 *   times inside the message are still shown in the teacher's own zone);
 * - planned only for teachers with a session in the report window; payload `{ localDate }` only — the
 *   text is composed at send time, so a retry or a late tick never sends stale data;
 * - sent only when obligations remain: every missing session report still inside the 7-day window
 *   (including automatic-MISSED sessions, which stay reportable, Q3); nothing is sent otherwise.
 * The per-session report reminders, T−120, T+3, T+10 and the daily schedule are separate and unchanged.
 */
export const TEACHER_REPORT_DIGEST_KIND = "TEACHER_REPORT_DIGEST";
export const REPORT_DIGEST_LOCAL_TIME = "23:00";

/** 11:00 PM of `localDate` in the academy's zone, as an instant. */
export function digestDueAt(localDate: string, timeZone: string): Date {
  return wallClockInputToUtc(`${localDate}T${REPORT_DIGEST_LOCAL_TIME}`, timeZone);
}
const MAX_LISTED = 10;

export type MissingSessionReport = {
  sessionId: string;
  studentId: string;
  studentName: string;
  subjectAr: string;
  subjectEn: string;
  scheduledStart: Date;
};

export type ReportDigestResult =
  | { kind: "send"; text: string }
  | { kind: "defer"; until: Date }
  | { kind: "skip"; reason: string };

export function composeReportDigest(input: {
  name: string;
  language: "ar" | "en";
  timeZone: string;
  items: MissingSessionReport[];
  link: (item: MissingSessionReport) => string | null;
}): string {
  const { language, items } = input;
  const listed = items.slice(0, MAX_LISTED);
  const rest = items.length - listed.length;
  const lines = listed.flatMap((item, index) => {
    const subject = language === "ar" ? item.subjectAr : item.subjectEn;
    const when = formatDateTime(item.scheduledStart, input.timeZone, language, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const url = input.link(item);
    return [`${index + 1}. ${item.studentName} · ${subject} · ${when}`, ...(url ? [`   ${url}`] : [])];
  });
  if (language === "en") {
    return [
      "📝 *Session reports still missing*",
      "",
      `${input.name}, ${items.length === 1 ? "1 session report still needs" : `${items.length} session reports still need`} to be submitted:`,
      "",
      ...lines,
      ...(rest > 0 ? ["", `…and ${rest} more on your dashboard.`] : []),
      "",
      "Reports can be submitted up to 7 days after the session.",
    ].join("\n");
  }
  return [
    "📝 *تقارير حصص لم تُسجل بعد*",
    "",
    `${input.name}، لديك ${items.length} ${items.length === 1 ? "تقرير حصة" : "تقارير حصص"} بانتظار التسجيل:`,
    "",
    ...lines,
    ...(rest > 0 ? ["", `…و${rest} أخرى في لوحة التحكم.`] : []),
    "",
    "يمكن تسجيل التقرير خلال 7 أيام من موعد الحصة.",
  ].join("\n");
}

/** Ended sessions inside the submission window whose roster students have no session report yet. */
async function findMissingSessionReports(teacherId: string, academyId: string, now: Date): Promise<MissingSessionReport[]> {
  const sessions = await prisma.session.findMany({
    where: {
      academyId,
      teacherId,
      OR: [{ status: { in: ["SCHEDULED", "COMPLETED"] } }, { status: "MISSED", missedSource: "AUTO" }],
      scheduledEnd: { gte: new Date(now.getTime() - SESSION_REPORT_WINDOW_MS), lte: now },
    },
    orderBy: { scheduledStart: "asc" },
    select: {
      id: true,
      scheduledStart: true,
      subject: { select: { nameAr: true, nameEn: true } },
      students: { select: { studentId: true, student: { select: { user: { select: { displayName: true } } } } } },
    },
  });
  if (!sessions.length) return [];
  const reports = await prisma.report.findMany({
    where: { sessionId: { in: sessions.map((session) => session.id) }, reportType: "SESSION_COMPLETION_REPORT" },
    select: { sessionId: true, studentId: true },
  });
  const reported = new Set(reports.map((report) => `${report.sessionId}:${report.studentId}`));
  return sessions.flatMap((session) =>
    session.students
      .filter((entry) => !reported.has(`${session.id}:${entry.studentId}`))
      .map((entry) => ({
        sessionId: session.id,
        studentId: entry.studentId,
        studentName: entry.student.user.displayName,
        subjectAr: session.subject.nameAr,
        subjectEn: session.subject.nameEn,
        scheduledStart: session.scheduledStart,
      })),
  );
}

/** Send-time composition and validity check for one teacher and local date. */
export async function buildTeacherReportDigest(
  teacherUserId: string,
  academyId: string,
  localDate: string,
  now: Date,
  link: (item: MissingSessionReport, language: "ar" | "en") => string | null = () => null,
): Promise<ReportDigestResult> {
  const teacher = await prisma.teacher.findFirst({
    where: { academyId, userId: teacherUserId },
    select: { id: true, user: { select: { displayName: true, preferredLanguage: true, timezone: true, isActive: true } } },
  });
  if (!teacher || !teacher.user.isActive) return { kind: "skip", reason: "Teacher not active." };
  const timeZone = teacher.user.timezone || "Africa/Cairo";
  // The academy's zone may have changed since planning: never send before 11:00 PM academy time.
  const due = digestDueAt(localDate, await getAcademyTimeZone(academyId));
  if (due.getTime() > now.getTime()) return { kind: "defer", until: due };
  const items = await findMissingSessionReports(teacher.id, academyId, now);
  if (!items.length) return { kind: "skip", reason: "No missing session reports." };
  const language = teacher.user.preferredLanguage === "en" ? "en" : "ar";
  return {
    kind: "send",
    text: composeReportDigest({ name: teacher.user.displayName, language, timeZone, items, link: (item) => link(item, language) }),
  };
}

/** Worker step: plan today's 11:00 PM digest (academy's local date) for active teachers with sessions in the window. */
export async function planTeacherReportDigests(now = new Date(), academyId?: string) {
  const teachers = await prisma.teacher.findMany({
    where: {
      user: { isActive: true },
      ...(academyId ? { academyId } : {}),
      // Only teachers who can owe a report: a session ended (or ending) within the report window.
      sessions: { some: { status: { not: "CANCELLED" }, scheduledEnd: { gte: new Date(now.getTime() - SESSION_REPORT_WINDOW_MS) } } },
    },
    select: { id: true, academyId: true, user: { select: { id: true } } },
  });
  const zones = new Map<string, string>();
  for (const academy of new Set(teachers.map((teacher) => teacher.academyId))) zones.set(academy, await getAcademyTimeZone(academy));
  const jobs: Prisma.NotificationJobCreateManyInput[] = [];
  for (const teacher of teachers) {
    const timeZone = zones.get(teacher.academyId)!;
    const localDate = zonedYmd(now, timeZone);
    jobs.push({
      academyId: teacher.academyId,
      sessionId: null,
      recipientUserId: teacher.user.id,
      kind: TEACHER_REPORT_DIGEST_KIND,
      dedupKey: `${TEACHER_REPORT_DIGEST_KIND}:${teacher.id}:${localDate}`,
      scheduledFor: digestDueAt(localDate, timeZone),
      payload: { localDate },
    });
  }
  if (jobs.length) await prisma.notificationJob.createMany({ data: jobs, skipDuplicates: true });
}
