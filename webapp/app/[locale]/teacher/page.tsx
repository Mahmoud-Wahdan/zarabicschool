import { getLocale, getTranslations } from "next-intl/server";

import ActivitySummary from "../../_components/dashboard/activity-summary";
import DashboardShell from "../../_components/dashboard-shell";
import PageHeader from "../../_components/ui/page-header";
import EmptyState from "../../_components/ui/empty-state";
import Icon from "../../_components/ui/icon";
import SessionJoinLink from "../../_components/session-join-link";
import { requireRole } from "../../../lib/dal";
import { prisma } from "../../../lib/prisma";
import { joinWindowState } from "../../../lib/config/session-join";
import { getJoinWindowMinutes } from "../../../lib/sessions/join-window";
import { currentMonthKey, formatMonthLabel, monthlySubmissionOpen, previousMonthKey } from "../../../lib/reports/month-key";
import { eligibleMonthlyStudents } from "../../../lib/reports/monthly";
import { getTeacherNextSession, getTeacherReportsToWrite, getTeacherSessionsMissingZoom } from "../../../lib/dashboard/teacher-overview";
import { calendarPeriod, getCalendarRangeSessions } from "../../../lib/dashboard/calendar-range";
import { countdownParts } from "../../../lib/dashboard/countdown";
import { getTeacherEarningsSummary } from "../../../lib/payroll/teacher-summary";
import { zonedDayRangeUtc, zonedYmd } from "../../../lib/schedules/recurrence";
import TeacherEarnings from "../../_components/dashboard/teacher-earnings";
import { parseMonthParam, parseView } from "../../../lib/calendar/month";
import SessionsCalendar from "../../_components/calendar/sessions-calendar";
import { Link } from "../../../i18n/navigation";

import AnnouncementsWidget from "../../_components/announcements/announcements-widget";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
export async function generateMetadata() {
  const t = await getTranslations("dashboard");
  return { title: `${t("teacher.title")} | Zarabicschool` };
}

export default async function TeacherDashboard({ searchParams }: { searchParams: Promise<{ view?: string; week?: string; month?: string; activity?: string }> }) {
  const user = await requireRole("TEACHER");
  const [t, tSessions, tTrial] = await Promise.all([
    getTranslations("dashboard"),
    getTranslations("sessions"),
    getTranslations("trial"),
  ]);
  const now = new Date();

  const zone = user.timezone || "Africa/Cairo";
  const params = await searchParams;
  const view = parseView(params.view);
  const month = parseMonthParam(params.month, now, zone);
  const period = calendarPeriod(view, { week: params.week, month }, now, zone);
  const [joinWindowMinutes, teacher, currentLocale] = await Promise.all([
    getJoinWindowMinutes(user.academyId),
    prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } }),
    getLocale(),
  ]);
  // In-app monthly-report reminder (owner decision 7, 2026-10-26): missing reports for
  // the PREVIOUS month in the teacher's calendar — the same month and eligibility rule
  // as the WhatsApp reminders and the Admin flag. Shown while submission is open (the
  // first 7 days of the month, owner 2026-12-06) and until submitted.
  const lastMonthKey = previousMonthKey(currentMonthKey(user.timezone || "Africa/Cairo", now));
  const monthlyOpen = monthlySubmissionOpen(lastMonthKey, user.timezone || "Africa/Cairo", now);
  const [earnings, today, missingZoom, nextSession, week, reportsToWrite, monthly] = await Promise.all([
    teacher ? getTeacherEarningsSummary(user.academyId, teacher.id, now, zone) : null,
    teacher ? getCalendarRangeSessions({ teacherId: teacher.id }, zonedDayRangeUtc(zonedYmd(now, zone), zone)) : [],
    teacher ? getTeacherSessionsMissingZoom(teacher.id, now) : [],
    teacher ? getTeacherNextSession(teacher.id, now) : null,
    teacher ? getCalendarRangeSessions({ teacherId: teacher.id }, period.range) : [],
    teacher ? getTeacherReportsToWrite(teacher.id, now) : [],
    teacher && monthlyOpen
      ? Promise.all([
          eligibleMonthlyStudents(teacher.id, lastMonthKey),
          prisma.monthlyReport.findMany({ where: { teacherId: teacher.id, monthKey: lastMonthKey }, select: { studentId: true } }),
        ])
      : null,
  ]);
  let monthlyMissing = 0;
  if (monthly) {
    const [eligible, submitted] = monthly;
    const submittedIds = new Set(submitted.map((row) => row.studentId));
    monthlyMissing = eligible.filter((student) => !submittedIds.has(student.studentId)).length;
  }
  const dateLocale = currentLocale === "ar" ? "ar-EG" : "en-GB";
  const timeFormat = localeDateTimeFormat(dateLocale, { timeZone: zone, hour: "numeric", minute: "2-digit" });
  const dayFormat = new Intl.DateTimeFormat(dateLocale, { timeZone: zone, weekday: "long", day: "numeric", month: "long" });
  const shortDay = new Intl.DateTimeFormat(dateLocale, { timeZone: zone, weekday: "short", day: "numeric", month: "short" });
  const subjectName = (subject: { nameAr: string; nameEn: string }) => (currentLocale === "ar" ? subject.nameAr : subject.nameEn);
  const separator = currentLocale === "ar" ? "، " : ", ";
  const nextState = nextSession ? joinWindowState(nextSession.scheduledStart, nextSession.scheduledEnd, now, joinWindowMinutes) : null;
  const countdown = nextSession ? countdownParts(nextSession.scheduledStart, now) : null;

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("teacher.title")} subtitle={t("teacher.welcome", { name: user.displayName })} />

      {earnings ? (
        <TeacherEarnings currencies={earnings.currencies} status={earnings.status} pendingWithoutRate={earnings.pendingWithoutRate} locale={currentLocale} />
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <section className="z-card flex flex-col rounded-xl p-4 sm:p-6 lg:col-span-3" aria-labelledby="teacher-next">
          <h2 id="teacher-next" className="text-title-md font-semibold text-on-surface-variant">{t("teacher.nextTitle")}</h2>
          {nextSession && nextState ? (
            <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-headline-md font-bold text-primary">{subjectName(nextSession.subject)}</p>
                <p className="mt-1 text-body-md text-on-surface tabular-nums">
                  {dayFormat.format(nextSession.scheduledStart)} · {timeFormat.format(nextSession.scheduledStart)} – {timeFormat.format(nextSession.scheduledEnd)}
                </p>
                <p className="mt-1 text-body-sm text-on-surface-variant">
                  {tSessions(`types.${nextSession.sessionType}`)} · {nextSession.students.map((row) => row.student.user.displayName).join(separator) || "—"}
                </p>
                {nextSession.students.some((row) => row.trialSession) ? (
                  <span className="badge badge--pending mt-2">{tTrial("teacherSession")}</span>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                {countdown && countdown.state !== "later" ? (
                  <span className={`badge ${countdown.state === "started" ? "badge--live" : "badge--info"} tabular-nums`}>
                    {countdown.state === "started" ? t("teacher.inProgress") : t("teacher.startsIn", { hours: countdown.hours, minutes: countdown.minutes })}
                  </span>
                ) : null}
                <SessionJoinLink windowMinutes={joinWindowMinutes} sessionId={nextSession.id} state={nextState} label={t("teacher.joinSession")} />
              </div>
            </div>
          ) : (
            <EmptyState icon="event_available" title={t("teacher.noNext")} />
          )}

          <div className="mt-5 border-t border-outline-variant pt-4">
            <h3 className="text-label-md font-semibold text-on-surface-variant">{t("teacher.todayTitle")}</h3>
            {today.length ? (
              <ul className="mt-1 flex flex-col">
                {today.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-body-md text-on-surface">
                        {subjectName(session.subject)} · {session.students.map((row) => row.student.user.displayName).join(separator) || "—"}
                      </span>
                      <span className="block text-label-sm text-on-surface-variant tabular-nums">
                        {timeFormat.format(session.scheduledStart)} – {timeFormat.format(session.scheduledEnd)}
                      </span>
                    </span>
                    <span className={`badge shrink-0 ${session.status === "COMPLETED" ? "badge--success" : session.status === "SCHEDULED" ? "badge--neutral" : "badge--danger"}`}>
                      {tSessions(`statuses.${session.status}`)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-body-sm text-on-surface-variant">{t("teacher.todayEmpty")}</p>
            )}
          </div>
        </section>

        <section className="z-card flex flex-col rounded-xl p-4 sm:p-6 lg:col-span-2" aria-labelledby="teacher-reports">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="teacher-reports" className="text-title-md font-semibold text-on-surface-variant">{t("teacher.reportsTitle")}</h2>
            <span className={`badge ${reportsToWrite.length ? "badge--pending" : "badge--neutral"} tabular-nums`}>{reportsToWrite.length}</span>
          </div>
          {reportsToWrite.length ? (
            <ul className="mt-2 -mx-2 flex flex-col">
              {reportsToWrite.slice(0, 6).map((item) => (
                <li key={`${item.sessionId}:${item.studentId}`}>
                  <Link
                    href={`/teacher/sessions/${item.sessionId}/report?studentId=${item.studentId}`}
                    className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-container-low"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body-md text-on-surface">{item.studentName} · {subjectName(item.subject)}</span>
                      <span className="block text-label-sm text-on-surface-variant tabular-nums">{shortDay.format(item.scheduledStart)} · {timeFormat.format(item.scheduledStart)}</span>
                    </span>
                    <span className={`badge ${item.state === "rejected" ? "badge--danger" : item.state === "reopened" ? "badge--info" : "badge--pending"} shrink-0`}>
                      {item.state === "rejected" ? t("teacher.reportRejected") : item.state === "reopened" ? t("teacher.reportReopened") : t("teacher.reportMissing")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="task_alt" title={t("teacher.reportsDone")} />
          )}
          {reportsToWrite.length > 6 ? (
            <Link href="/teacher/sessions" className="mt-2 text-label-md text-secondary underline-offset-2 hover:underline">{t("teacher.reportsMore", { count: reportsToWrite.length - 6 })}</Link>
          ) : null}
          {monthlyMissing > 0 ? (
            <Link
              href={`/teacher/monthly-reports?month=${lastMonthKey}`}
              className="mt-auto flex items-center gap-2 rounded-lg bg-error-container/60 px-3 py-2 text-body-sm font-semibold text-on-error-container"
            >
              <Icon name="flag" size={18} />
              {t("teacher.monthlyMissing", { count: monthlyMissing, month: formatMonthLabel(lastMonthKey, currentLocale === "en" ? "en" : "ar") })}
            </Link>
          ) : null}
        </section>
      </div>

      {missingZoom.length ? (
        <section className="z-card mt-4 rounded-xl p-4 sm:p-6" aria-labelledby="teacher-zoom">
          <div className="flex items-center gap-2">
            <Icon name="videocam_off" size={20} className="text-error" />
            <h2 id="teacher-zoom" className="text-title-md font-semibold text-on-surface">{t("teacher.zoomTitle")}</h2>
            <span className="badge badge--danger tabular-nums">{missingZoom.length}</span>
          </div>
          <p className="mt-1 text-body-sm text-on-surface-variant">{t("teacher.zoomHint")}</p>
          <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
            {missingZoom.map((session) => (
              <li key={session.id} className="flex items-center justify-between gap-3 py-2 text-body-md text-on-surface">
                <span className="truncate">{subjectName(session.subject)}</span>
                <span className="shrink-0 text-label-md text-on-surface-variant tabular-nums">{shortDay.format(session.scheduledStart)} · {timeFormat.format(session.scheduledStart)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <AnnouncementsWidget academyId={user.academyId} timeZone={zone} />
      <ActivitySummary user={user} now={now} query={params} />

      <SessionsCalendar
        title={t("teacher.weekTitle")}
        subtitle={t("teacher.calendarSubtitle")}
        view={view}
        weekStart={period.weekStart}
        month={month}
        monthDays={period.grid?.days ?? null}
        sessions={week}
        now={now}
        timeZone={zone}
        locale={currentLocale}
        basePath="/teacher"
        sessionHref={(session) => (session.scheduledEnd.getTime() <= now.getTime() ? `/teacher/sessions/${session.id}/report` : null)}
        show="students"
        scheduleHref="/teacher/sessions"
        scheduleLabel={t("teacher.actions.schedule")}
        exportName="my-sessions"
      />
    </DashboardShell>
  );
}
