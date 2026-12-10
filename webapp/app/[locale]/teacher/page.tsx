import { getLocale, getTranslations } from "next-intl/server";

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
import { countdownParts } from "../../../lib/dashboard/countdown";
import { getTeacherEarningsSummary } from "../../../lib/payroll/teacher-summary";
import { getTeacherRosterReportStatuses } from "../../../lib/reports/roster-status";
import { getTeacherScheduleSessions, localDayRange, localYmd, nextYmd } from "../../../lib/sessions/teacher-schedule";
import TeacherEarnings from "../../_components/dashboard/teacher-earnings";
import TeacherToday from "../../_components/dashboard/teacher-today";
import TeacherWeekStrip from "../../_components/dashboard/teacher-week-strip";
import { Link } from "../../../i18n/navigation";

import AnnouncementsWidget from "../../_components/announcements/announcements-widget";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
import { zoneLabel } from "../../../lib/schedules/zone-label";
export async function generateMetadata() {
  const t = await getTranslations("dashboard");
  return { title: `${t("teacher.title")} | Zarabicschool` };
}

/**
 * Teacher home (teacher audit 2026-12-09, owner 2026-12-10): what is next comes first — the next
 * class with its join button, today's classes with one action each, the reports she owes, then
 * one "due to you" line, the week at a glance and the latest announcement. Academy analytics and
 * the full calendar live on Indicators and My Schedule (Week) instead.
 */
export default async function TeacherDashboard() {
  const user = await requireRole("TEACHER");
  const [t, tTrial] = await Promise.all([getTranslations("dashboard"), getTranslations("trial")]);
  const now = new Date();

  const zone = user.timezone || "Africa/Cairo";
  const [joinWindowMinutes, teacher, currentLocale] = await Promise.all([
    getJoinWindowMinutes(user.academyId),
    prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } }),
    getLocale(),
  ]);
  // In-app monthly-report reminder (owner decision 7, 2026-10-26): missing reports for
  // the PREVIOUS month in the teacher's calendar — the same month and eligibility rule
  // as the WhatsApp reminders and the Admin flag. Shown while submission is open (the
  // first 7 days of the month, owner 2026-12-06) and until submitted.
  const lastMonthKey = previousMonthKey(currentMonthKey(zone, now));
  const monthlyOpen = monthlySubmissionOpen(lastMonthKey, zone, now);
  const today = localYmd(now, zone);
  const todayRange = localDayRange(today, zone);
  let lastDay = today;
  for (let i = 0; i < 6; i++) lastDay = nextYmd(lastDay);
  const weekEnd = localDayRange(lastDay, zone).end;
  const [earnings, week, missingZoom, nextSession, reportsToWrite, monthly] = await Promise.all([
    teacher ? getTeacherEarningsSummary(user.academyId, teacher.id, now, zone) : null,
    getTeacherScheduleSessions(user, { start: todayRange.start, end: weekEnd }, null),
    teacher ? getTeacherSessionsMissingZoom(teacher.id, now) : [],
    teacher ? getTeacherNextSession(teacher.id, now) : null,
    teacher ? getTeacherReportsToWrite(teacher.id, now) : [],
    teacher && monthlyOpen
      ? Promise.all([
          eligibleMonthlyStudents(teacher.id, lastMonthKey),
          prisma.monthlyReport.findMany({ where: { teacherId: teacher.id, monthKey: lastMonthKey }, select: { studentId: true } }),
        ])
      : null,
  ]);
  const todaySessions = week.filter((session) => session.scheduledStart >= todayRange.start && session.scheduledStart < todayRange.end);
  const reportStatuses = await getTeacherRosterReportStatuses(user.id, user.academyId, todaySessions.map((session) => session.id));
  let monthlyMissing = 0;
  if (monthly) {
    const [eligible, submitted] = monthly;
    const submittedIds = new Set(submitted.map((row) => row.studentId));
    monthlyMissing = eligible.filter((student) => !submittedIds.has(student.studentId)).length;
  }
  const timeFormat = localeDateTimeFormat(currentLocale, { timeZone: zone, hour: "numeric", minute: "2-digit" });
  const dayFormat = localeDateTimeFormat(currentLocale, { timeZone: zone, weekday: "long", day: "numeric", month: "long" });
  const shortDay = localeDateTimeFormat(currentLocale, { timeZone: zone, weekday: "short", day: "numeric", month: "short" });
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "numeric", hourCycle: "h23" }).format(now));
  const subjectName = (subject: { nameAr: string; nameEn: string }) => (currentLocale === "ar" ? subject.nameAr : subject.nameEn);
  const separator = currentLocale === "ar" ? "، " : ", ";
  const nextState = nextSession ? joinWindowState(nextSession.scheduledStart, nextSession.scheduledEnd, now, joinWindowMinutes) : null;
  const countdown = nextSession ? countdownParts(nextSession.scheduledStart, now) : null;
  const firstName = user.displayName.split(" ")[0] || user.displayName;

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader
        title={t(hour < 12 ? "teacher.home.greetingMorning" : "teacher.home.greetingEvening", { name: firstName })}
        subtitle={`${dayFormat.format(now)} · ${zoneLabel(zone, currentLocale, now)}`}
      />

      <section className="z-card rounded-xl border-secondary/40 p-4 sm:p-6" aria-labelledby="teacher-next">
        <h2 id="teacher-next" className="text-title-md font-semibold text-on-surface-variant">{t("teacher.nextTitle")}</h2>
        {nextSession && nextState ? (
          <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-headline-md font-bold text-primary tabular-nums">
                {timeFormat.format(nextSession.scheduledStart)} – {timeFormat.format(nextSession.scheduledEnd)}
              </p>
              <p className="mt-1 text-body-md text-on-surface">
                {subjectName(nextSession.subject)} · {nextSession.students.map((row) => row.student.user.displayName).join(separator) || "—"}
              </p>
              <p className="mt-1 text-body-sm text-on-surface-variant">{dayFormat.format(nextSession.scheduledStart)}</p>
              {nextSession.students.some((row) => row.trialSession) ? (
                <span className="badge badge--honor mt-2">{tTrial("teacherSession")}</span>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
              {countdown && countdown.state !== "later" ? (
                <span className={`badge ${countdown.state === "started" ? "badge--live" : "badge--info"} self-start tabular-nums sm:self-end`}>
                  {countdown.state === "started" ? t("teacher.inProgress") : t("teacher.startsIn", { hours: countdown.hours, minutes: countdown.minutes })}
                </span>
              ) : null}
              <SessionJoinLink windowMinutes={joinWindowMinutes} sessionId={nextSession.id} state={nextState} label={t("teacher.home.join")} />
            </div>
          </div>
        ) : (
          <EmptyState icon="event_available" title={t("teacher.noNext")} />
        )}
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <TeacherToday sessions={todaySessions} reportStatuses={reportStatuses} now={now} timeZone={zone} locale={currentLocale} joinWindowMinutes={joinWindowMinutes} t={t} />
        </div>

        <section className="z-card flex flex-col rounded-xl p-4 sm:p-6 lg:col-span-2" aria-labelledby="teacher-reports">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="teacher-reports" className="text-title-md font-semibold text-primary">{t("teacher.reportsTitle")}</h2>
            <span className={`badge ${reportsToWrite.length ? "badge--pending" : "badge--neutral"} tabular-nums`}>{reportsToWrite.length}</span>
          </div>
          {reportsToWrite.length ? (
            <ul className="mt-2 -mx-2 flex flex-col">
              {reportsToWrite.slice(0, 6).map((item) => (
                <li key={`${item.sessionId}:${item.studentId}`}>
                  <Link
                    href={`/teacher/sessions/${item.sessionId}/report?studentId=${item.studentId}`}
                    className="flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-container-low"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body-md text-on-surface">{item.studentName} · {subjectName(item.subject)}</span>
                      <span className="block text-label-sm text-on-surface-variant tabular-nums">{shortDay.format(item.scheduledStart)} · {timeFormat.format(item.scheduledStart)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <span className={`badge ${item.state === "rejected" ? "badge--danger" : item.state === "reopened" ? "badge--info" : "badge--pending"}`}>
                        {item.state === "rejected" ? t("teacher.reportRejected") : item.state === "reopened" ? t("teacher.reportReopened") : t("teacher.reportMissing")}
                      </span>
                      <Icon name={currentLocale === "ar" ? "chevron_left" : "chevron_right"} size={18} className="text-on-surface-variant" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="task_alt" title={t("teacher.reportsDone")} />
          )}
          {reportsToWrite.length > 6 ? (
            <Link href="/teacher/sessions" className="mt-2 inline-flex min-h-11 items-center text-label-md text-secondary underline-offset-2 hover:underline">{t("teacher.reportsMore", { count: reportsToWrite.length - 6 })}</Link>
          ) : null}
          {monthlyMissing > 0 ? (
            <Link
              href={`/teacher/monthly-reports?month=${lastMonthKey}`}
              className="mt-auto flex min-h-11 items-center gap-2 rounded-lg bg-error-container/60 px-3 py-2 text-body-sm font-semibold text-on-error-container"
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

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {earnings ? <TeacherEarnings currencies={earnings.currencies} status={earnings.status} locale={currentLocale} t={t} /> : null}
        </div>
        <div className="lg:col-span-3">
          <TeacherWeekStrip starts={week.map((session) => session.scheduledStart)} today={today} timeZone={zone} locale={currentLocale} t={t} />
        </div>
      </div>

      <AnnouncementsWidget academyId={user.academyId} timeZone={zone} />
    </DashboardShell>
  );
}
