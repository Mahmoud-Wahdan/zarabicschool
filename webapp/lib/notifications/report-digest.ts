import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../prisma";
import { SESSION_REPORT_WINDOW_MS } from "../reports/deadlines";
import { formatDateTime } from "../schedules/display";
import { zonedDayRangeUtc, zonedYmd } from "../schedules/recurrence";

/**
 * Consolidated teacher report reminder (owner directive 2026-12-06 §2):
 * - one job per teacher per local date, due REPORT_DIGEST_DELAY_MS after that day's final
 *   non-cancelled session ends (after the per-session nudge chain: end, +15 min, +30 min);
 * - payload `{ localDate }` only — the text is composed at send time, so a retry or a
 *   late tick never sends stale data;
 * - if the day's final session moved later, the job is deferred to the new time; if the
 *   day has no session any more, or no report is missing, nothing is sent;
 * - lists every missing session report still inside the 7-day submission window.
 */
export const TEACHER_REPORT_DIGEST_KIND = "TEACHER_REPORT_DIGEST";
export const REPORT_DIGEST_DELAY_MS = 30 * 60 * 1000;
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

/** The end of the teacher's final non-cancelled session on `localDate`, or null. */
async function finalSessionEnd(teacherId: string, academyId: string, localDate: string, timeZone: string) {
  const range = zonedDayRangeUtc(localDate, timeZone);
  const last = await prisma.session.findFirst({
    where: { academyId, teacherId, status: { notIn: ["CANCELLED", "MISSED"] }, scheduledStart: { gte: range.start, lt: range.end } },
    orderBy: { scheduledEnd: "desc" },
    select: { scheduledEnd: true },
  });
  return last?.scheduledEnd ?? null;
}

/** Ended sessions inside the submission window whose roster students have no session report yet. */
async function findMissingSessionReports(teacherId: string, academyId: string, now: Date): Promise<MissingSessionReport[]> {
  const sessions = await prisma.session.findMany({
    where: {
      academyId,
      teacherId,
      status: { in: ["SCHEDULED", "COMPLETED"] },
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
  const lastEnd = await finalSessionEnd(teacher.id, academyId, localDate, timeZone);
  if (!lastEnd) return { kind: "skip", reason: "No sessions left for that day." };
  const due = new Date(lastEnd.getTime() + REPORT_DIGEST_DELAY_MS);
  if (due.getTime() > now.getTime()) return { kind: "defer", until: due };
  const items = await findMissingSessionReports(teacher.id, academyId, now);
  if (!items.length) return { kind: "skip", reason: "No missing session reports." };
  const language = teacher.user.preferredLanguage === "en" ? "en" : "ar";
  return {
    kind: "send",
    text: composeReportDigest({ name: teacher.user.displayName, language, timeZone, items, link: (item) => link(item, language) }),
  };
}

/** Worker step: plan today's digest (teacher's local date) for every active teacher with a session today. */
export async function planTeacherReportDigests(now = new Date(), academyId?: string) {
  const teachers = await prisma.teacher.findMany({
    where: { user: { isActive: true }, ...(academyId ? { academyId } : {}) },
    select: { id: true, academyId: true, user: { select: { id: true, timezone: true } } },
  });
  const jobs: Prisma.NotificationJobCreateManyInput[] = [];
  for (const teacher of teachers) {
    const timeZone = teacher.user.timezone || "Africa/Cairo";
    const localDate = zonedYmd(now, timeZone);
    const lastEnd = await finalSessionEnd(teacher.id, teacher.academyId, localDate, timeZone);
    if (!lastEnd) continue;
    jobs.push({
      academyId: teacher.academyId,
      sessionId: null,
      recipientUserId: teacher.user.id,
      kind: TEACHER_REPORT_DIGEST_KIND,
      dedupKey: `${TEACHER_REPORT_DIGEST_KIND}:${teacher.id}:${localDate}`,
      scheduledFor: new Date(lastEnd.getTime() + REPORT_DIGEST_DELAY_MS),
      payload: { localDate },
    });
  }
  if (jobs.length) await prisma.notificationJob.createMany({ data: jobs, skipDuplicates: true });
}
