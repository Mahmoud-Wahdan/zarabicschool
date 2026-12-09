import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import TeacherSessionCard, { type SessionCardCopy } from "../../../_components/sessions/teacher-session-card";
import TeacherRequests from "../../../_components/sessions/teacher-requests";
import Icon from "../../../_components/ui/icon";
import PageHeader from "../../../_components/ui/page-header";
import { Link } from "../../../../i18n/navigation";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { getJoinWindowMinutes } from "../../../../lib/sessions/join-window";
import { getTeacherRosterReportStatuses } from "../../../../lib/reports/roster-status";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";
import {
  getTeacherScheduleSessions,
  getTeacherScheduleStudents,
  localDayRange,
  localYmd,
  nextYmd,
  parseScheduleFilters,
  type ScheduleSession,
} from "../../../../lib/sessions/teacher-schedule";

/**
 * Teacher My Schedule (owner, 2026-12-09): Today's and Tomorrow's classes only, with a compact Date/Student
 * filter. A chosen date shows that day (any day); Reset returns to Today and Tomorrow. Each card's View button
 * opens the student's own session history. No session or history record is removed — older sessions are
 * reached through the student history page.
 */
export default async function TeacherSessionsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tTrial, tLifecycle] = await Promise.all([
    getTranslations("sessions"),
    getTranslations("trial"),
    getTranslations("sessionLifecycle"),
  ]);
  const copy: SessionCardCopy = { t, tTrial, tLifecycle };
  const now = new Date();
  const filters = parseScheduleFilters((await searchParams) ?? {});
  const today = localYmd(now, user.timezone);
  const tomorrow = nextYmd(today);

  const [joinWindowMinutes, students, teacherProfile] = await Promise.all([
    getJoinWindowMinutes(user.academyId),
    getTeacherScheduleStudents(user),
    prisma.teacher.findFirst({ where: { academyId: user.academyId, userId: user.id }, select: { id: true } }),
  ]);
  const range = filters.date
    ? localDayRange(filters.date, user.timezone)
    : { start: localDayRange(today, user.timezone).start, end: localDayRange(tomorrow, user.timezone).end };
  const sessions = await getTeacherScheduleSessions(user, range, filters.studentId);
  const reportStatuses = await getTeacherRosterReportStatuses(user.id, user.academyId, sessions.map((session) => session.id));

  const dayFormat = localeDateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const sectionDay = (ymd: string) => dayFormat.format(new Date(`${ymd}T12:00:00Z`));
  const inDay = (ymd: string) => {
    const day = localDayRange(ymd, user.timezone);
    return sessions.filter((session) => session.scheduledStart >= day.start && session.scheduledStart < day.end);
  };
  const filtered = Boolean(filters.date || filters.studentId);

  const section = (id: string, title: string, subtitle: string, list: ScheduleSession[], empty: string) => (
    <section className="mt-6" aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-headline-sm font-bold text-primary">{title}</h2>
        <span className="text-body-sm text-on-surface-variant">{subtitle}</span>
      </div>
      {list.length ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((session) => (
            <TeacherSessionCard
              key={session.id}
              session={session}
              now={now}
              timeZone={user.timezone}
              locale={locale}
              joinWindowMinutes={joinWindowMinutes}
              reportStatuses={reportStatuses}
              copy={copy}
            />
          ))}
        </div>
      ) : (
        <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{empty}</p>
      )}
    </section>
  );

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("teacher.title")} subtitle={t("teacher.subtitle")} />

      <form method="get" className="z-card mt-4 grid gap-3 rounded-xl p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-end">
        <label className="flex flex-col gap-1 text-label-md text-on-surface-variant">
          {t("teacher.filterDate")}
          <input type="date" name="date" defaultValue={filters.date ?? ""} className="z-input w-full" />
        </label>
        <label className="flex flex-col gap-1 text-label-md text-on-surface-variant">
          {t("teacher.filterStudent")}
          <select name="student" defaultValue={filters.studentId ?? ""} className="z-input w-full">
            <option value="">{t("teacher.allStudents")}</option>
            {students.map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1 sm:flex-none">
            <Icon name="search" size={16} />
            <span>{t("teacher.search")}</span>
          </button>
          {filtered ? (
            <Link href="/teacher/sessions" className="btn btn-outline flex-1 sm:flex-none">
              <Icon name="autorenew" size={16} />
              <span>{t("teacher.reset")}</span>
            </Link>
          ) : null}
        </div>
      </form>

      {filters.date
        ? section("schedule-date", t("teacher.dateResults", { date: sectionDay(filters.date) }), "", sessions, t("teacher.dateEmpty"))
        : (
          <>
            {section("schedule-today", t("teacher.today"), sectionDay(today), inDay(today), t("teacher.todayEmpty"))}
            {section("schedule-tomorrow", t("teacher.tomorrow"), sectionDay(tomorrow), inDay(tomorrow), t("teacher.tomorrowEmpty"))}
          </>
        )}

      {teacherProfile ? <TeacherRequests teacherId={teacherProfile.id} userId={user.id} academyId={user.academyId} timeZone={user.timezone} locale={locale} /> : null}
    </DashboardShell>
  );
}
