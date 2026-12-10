import { getLocale, getTranslations } from "next-intl/server";

import SessionsCalendar from "../../../_components/calendar/sessions-calendar";
import DashboardShell from "../../../_components/dashboard-shell";
import TeacherSessionCard, { type SessionCardCopy } from "../../../_components/sessions/teacher-session-card";
import TeacherRequests from "../../../_components/sessions/teacher-requests";
import Icon from "../../../_components/ui/icon";
import PageHeader from "../../../_components/ui/page-header";
import { Link } from "../../../../i18n/navigation";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { calendarPeriod, getCalendarRangeSessions } from "../../../../lib/dashboard/calendar-range";
import { parseMonthParam, parseView } from "../../../../lib/calendar/month";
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

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * Teacher My Schedule (owner, 2026-12-09; teacher audit 2026-12-10). Two tabs: "Today & tomorrow"
 * (the default; a Date/Student filter shows any day or one student, Reset returns here) and
 * "Week" — the week/month/table calendar that used to be the separate Weekly calendar page and
 * the dashboard calendar. Each card's student-history link opens that student's sessions.
 * No session or history record is removed.
 */
export default async function TeacherSessionsPage({ searchParams }: { searchParams?: Promise<Params> } = {}) {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tTrial, tLifecycle, tDashboard] = await Promise.all([
    getTranslations("sessions"),
    getTranslations("trial"),
    getTranslations("sessionLifecycle"),
    getTranslations("dashboard"),
  ]);
  const copy: SessionCardCopy = { t, tTrial, tLifecycle, tDashboard };
  const now = new Date();
  const params = (await searchParams) ?? {};
  const weekTab = first(params.tab) === "week";
  const zone = user.timezone || "Africa/Cairo";

  const tabs = (
    <nav className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-surface-container-low p-1 sm:inline-grid sm:w-auto" aria-label={t("teacher.title")}>
      {([["days", "/teacher/sessions", !weekTab, "today"], ["week", "/teacher/sessions?tab=week", weekTab, "date_range"]] as const).map(([key, href, active, icon]) => (
        <Link
          key={key}
          href={href}
          aria-current={active ? "page" : undefined}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 text-label-md ${
            active ? "bg-surface-container-lowest font-semibold text-primary shadow-sm" : "text-on-surface-variant hover:text-on-surface"
          }`}
        >
          <Icon name={icon === "today" ? "event" : icon} size={18} />
          {t(key === "days" ? "teacher.tabDays" : "teacher.tabWeek")}
        </Link>
      ))}
    </nav>
  );

  const teacherProfile = await prisma.teacher.findFirst({ where: { academyId: user.academyId, userId: user.id }, select: { id: true } });

  if (weekTab) {
    const view = parseView(first(params.view));
    const month = parseMonthParam(first(params.month), now, zone);
    const period = calendarPeriod(view, { week: first(params.week), month }, now, zone);
    const sessions = teacherProfile ? await getCalendarRangeSessions({ teacherId: teacherProfile.id }, period.range) : [];
    return (
      <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
        <PageHeader title={t("teacher.title")} subtitle={t("teacher.subtitle")} />
        {tabs}
        <div className="mt-4">
          <SessionsCalendar
            title={t("teacher.weekTitle")}
            subtitle={t("teacher.weekSubtitle")}
            view={view}
            weekStart={period.weekStart}
            month={month}
            monthDays={period.grid?.days ?? null}
            sessions={sessions}
            now={now}
            timeZone={zone}
            locale={locale}
            basePath="/teacher/sessions"
            baseQuery={{ tab: "week" }}
            sessionHref={(session) => (session.scheduledEnd.getTime() <= now.getTime() ? `/teacher/sessions/${session.id}/report` : null)}
            show="students"
            exportName="my-sessions"
          />
        </div>
      </DashboardShell>
    );
  }

  const filters = parseScheduleFilters(params);
  const today = localYmd(now, zone);
  const tomorrow = nextYmd(today);
  const [joinWindowMinutes, students] = await Promise.all([getJoinWindowMinutes(user.academyId), getTeacherScheduleStudents(user)]);
  const range = filters.date
    ? localDayRange(filters.date, zone)
    : { start: localDayRange(today, zone).start, end: localDayRange(tomorrow, zone).end };
  const sessions = await getTeacherScheduleSessions(user, range, filters.studentId);
  const reportStatuses = await getTeacherRosterReportStatuses(user.id, user.academyId, sessions.map((session) => session.id));

  const dayFormat = localeDateTimeFormat(locale, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const sectionDay = (ymd: string) => dayFormat.format(new Date(`${ymd}T12:00:00Z`));
  const inDay = (ymd: string) => {
    const day = localDayRange(ymd, zone);
    return sessions.filter((session) => session.scheduledStart >= day.start && session.scheduledStart < day.end);
  };
  const filtered = Boolean(filters.date || filters.studentId);

  const section = (id: string, title: string, subtitle: string, list: ScheduleSession[], empty: React.ReactNode) => (
    <section className="mt-6" aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-headline-sm font-bold text-primary">{title}</h2>
        <span className="text-body-sm text-on-surface-variant">{subtitle}</span>
      </div>
      {list.length ? (
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {list.map((session) => (
            <TeacherSessionCard
              key={session.id}
              session={session}
              now={now}
              timeZone={zone}
              locale={locale}
              joinWindowMinutes={joinWindowMinutes}
              reportStatuses={reportStatuses}
              copy={copy}
            />
          ))}
        </div>
      ) : (
        <div className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{empty}</div>
      )}
    </section>
  );

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("teacher.title")} subtitle={t("teacher.subtitle")} />
      {tabs}

      <details className="group mt-3" open={filtered}>
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 text-label-md font-semibold text-secondary hover:bg-surface-container-low">
          <Icon name="search" size={18} />
          {t("teacher.otherDay")}
          <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <form method="get" className="z-card mt-2 grid gap-3 rounded-xl p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-end">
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
            <button type="submit" className="btn btn-primary min-h-11 flex-1 sm:flex-none">
              <Icon name="search" size={16} />
              <span>{t("teacher.search")}</span>
            </button>
            {filtered ? (
              <Link href="/teacher/sessions" className="btn btn-outline min-h-11 flex-1 sm:flex-none">
                <Icon name="autorenew" size={16} />
                <span>{t("teacher.reset")}</span>
              </Link>
            ) : null}
          </div>
        </form>
      </details>

      {filters.date
        ? section("schedule-date", t("teacher.dateResults", { date: sectionDay(filters.date) }), "", sessions, (
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {t("teacher.dateEmpty")}
            <Link href="/teacher/sessions?tab=week" className="font-semibold text-secondary underline-offset-2 hover:underline">{t("teacher.dateEmptyAction")}</Link>
          </span>
        ))
        : (
          <>
            {section("schedule-today", t("teacher.today"), sectionDay(today), inDay(today), t("teacher.todayEmpty"))}
            {section("schedule-tomorrow", t("teacher.tomorrow"), sectionDay(tomorrow), inDay(tomorrow), t("teacher.tomorrowEmpty"))}
          </>
        )}

      {teacherProfile ? <TeacherRequests teacherId={teacherProfile.id} userId={user.id} academyId={user.academyId} timeZone={zone} locale={locale} /> : null}
    </DashboardShell>
  );
}
