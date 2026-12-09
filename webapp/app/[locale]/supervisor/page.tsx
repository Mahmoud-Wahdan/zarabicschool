import { getLocale, getTranslations } from "next-intl/server";

import ActivitySummary from "../../_components/dashboard/activity-summary";
import DashboardShell from "../../_components/dashboard-shell";
import EmptyState from "../../_components/ui/empty-state";
import PageHeader from "../../_components/ui/page-header";
import { ActionRow, LateSessionsAlert, TodayCard, TrialQueueCard, ExpiredReportsCard, MakeupFollowUpsCard, ReopeningRequestsCard, UnattendedSessionsCard } from "../../_components/dashboard/ops-sections";
import { getExpiredReportFollowUps, getOperationsQueues, getStaffFollowUps } from "../../../lib/dashboard/operations-queues";
import { TEACHER_LATE_REMINDER_MINUTES } from "../../../lib/config/lateness";
import { Link } from "../../../i18n/navigation";
import { prisma } from "../../../lib/prisma";
import { validateZoomUrl } from "../../../lib/validation/zoom-url";
import { requireRole } from "../../../lib/dal";
import { getAdminActionCounts, getTeacherAlerts } from "../../../lib/dashboard/admin-overview";
import { getPendingSessionChangeRequestCount } from "../../../lib/dashboard/supervisor-change-requests";
import { calendarPeriod, getOperationsCalendar } from "../../../lib/dashboard/calendar-range";
import { parseMonthParam, parseView } from "../../../lib/calendar/month";
import SessionsCalendar from "../../_components/calendar/sessions-calendar";
import { getTeacherFlagCounts } from "../../../lib/reports/teacher-flag-counts";

import AnnouncementsWidget from "../../_components/announcements/announcements-widget";
import { localeDateTimeFormat } from "../../../lib/schedules/display";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "supervisor" });
  return { title: `${t("title")} | Zarabicschool` };
}

/**
 * Supervisor home (owner, 2026-10-31): the Admin's operations dashboard without any
 * money (CONTEXT §4), with teacher alerts in place of the money card. Applications are
 * Admin-only pages, so they are not listed here. 2026-12-06: late/unjoined classes and
 * the Free Trial queue (operational counts only).
 */
export default async function SupervisorDashboard({ searchParams }: { searchParams: Promise<{ view?: string; week?: string; month?: string; activity?: string }> }) {
  const user = await requireRole("SUPERVISOR");
  const locale = await getLocale();
  const t = await getTranslations("supervisorDash");
  const tAdmin = await getTranslations("adminDash");

  const now = new Date();
  const viewerZone = user.timezone || "Africa/Cairo";
  const params = await searchParams;
  const view = parseView(params.view);
  const month = parseMonthParam(params.month, now, viewerZone);
  const period = calendarPeriod(view, { week: params.week, month }, now, viewerZone);
  const [actions, flagCounts, alerts, calendar, upcoming, pendingSessionChanges, queues, staff] = await Promise.all([
    getAdminActionCounts(user.academyId),
    getTeacherFlagCounts(user.academyId),
    getTeacherAlerts(user.academyId),
    getOperationsCalendar(user.academyId, period.range, now, viewerZone),
    prisma.session.findMany({
      where: {
        academyId: user.academyId,
        status: "SCHEDULED",
        scheduledStart: { gte: now, lt: new Date(now.getTime() + 24 * 60 * 60 * 1000) },
      },
      orderBy: { scheduledStart: "asc" },
      select: { id: true, scheduledStart: true, zoomJoinUrl: true, teacher: { select: { user: { select: { displayName: true } } } } },
    }),
    getPendingSessionChangeRequestCount(user.academyId),
    getOperationsQueues(user.academyId, now),
    getStaffFollowUps(user.academyId, now),
  ]);
  const needsZoom = upcoming.filter(session => !validateZoomUrl(session.zoomJoinUrl).ok);
  const sessionTime = localeDateTimeFormat(locale, { timeZone: viewerZone, weekday: "short", hour: "numeric", minute: "2-digit" });
  const actionTotal = actions.reports + actions.sessionRequests + actions.complaints + pendingSessionChanges;

  // Batch 5 (R16, A6, A9): expired reports for staff.
  const expiredReports = await getExpiredReportFollowUps(user.academyId, now);
  return (
    <DashboardShell
      role={user.role}
      userName={user.displayName}
      timezone={user.timezone}
      navBadges={{ reports: actions.reports, requests: actions.sessionRequests }}
    >
      <PageHeader title={t("title")} subtitle={t("subtitle")} />

      {needsZoom.length > 0 && (
        <section className="z-card mb-4 rounded-xl p-4" aria-labelledby="zoom-alerts">
          <h2 id="zoom-alerts" className="text-title-md font-semibold">{t("zoomAlerts")}</h2>
          <ul className="divide-y divide-outline-variant">
            {needsZoom.map(session => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{session.teacher.user.displayName} · {sessionTime.format(session.scheduledStart)}</span>
                <Link className="btn btn-outline" href={`/admin/sessions?session=${session.id}#session-${session.id}`}>{t("fixZoom")}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LateSessionsAlert sessions={queues.lateUnstarted} minutes={TEACHER_LATE_REMINDER_MINUTES} timeZone={viewerZone} locale={locale} />
      <UnattendedSessionsCard sessions={staff.unattended} timeZone={viewerZone} locale={locale} />
      <ReopeningRequestsCard items={staff.reopenings} timeZone={viewerZone} locale={locale} />
      <MakeupFollowUpsCard items={staff.makeups} timeZone={viewerZone} locale={locale} />
      <ExpiredReportsCard items={expiredReports} timeZone={viewerZone} locale={locale} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <TodayCard sessions={calendar.todaySessions} now={now} />

        <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby="dash-actions">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="dash-actions" className="text-title-md font-semibold text-on-surface-variant">{tAdmin("actionsTitle")}</h2>
            <span className="text-label-md text-on-surface-variant tabular-nums">{tAdmin("actionsTotal", { count: actionTotal })}</span>
          </div>
          <ul className="mt-2 -mx-2 flex flex-col">
            <ActionRow href="/supervisor/reports" icon="fact_check" label={tAdmin("actionReports")} count={actions.reports} tone="honor" />
            {staff.reviewsOverdue > 0 ? <ActionRow href="/supervisor/reports" icon="schedule" label={tAdmin("reviewsOverdue")} count={staff.reviewsOverdue} tone="danger" /> : null}
            <ActionRow href="/supervisor/session-requests" icon="event" label={tAdmin("actionRequests")} count={actions.sessionRequests} tone="pending" />
            <ActionRow href="/admin/sessions" icon="edit_calendar" label={t("actionSessionChanges")} count={pendingSessionChanges} tone="pending" />
            <ActionRow href="/admin/complaints" icon="feedback" label={tAdmin("actionComplaints")} count={actions.complaints} tone="danger" />
          </ul>
        </section>

        <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby="dash-alerts">
          <h2 id="dash-alerts" className="text-title-md font-semibold text-on-surface-variant">{t("alertsTitle")}</h2>
          {alerts.length ? (
            <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
              {alerts.map((alert) => (
                <li key={alert.teacherId} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="truncate text-body-md text-on-surface">{alert.name}</span>
                  <span className="flex shrink-0 gap-1.5">
                    {alert.late ? <Link href="/supervisor/reports" className="badge badge--danger">{t("alertLate", { count: alert.late })}</Link> : null}
                    {alert.monthly ? <Link href="/supervisor/monthly-reports" className="badge badge--pending">{t("alertMonthly", { count: alert.monthly })}</Link> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon="verified" title={t("alertsNone")} />
          )}
          <p className="mt-auto pt-3 text-label-md text-on-surface-variant">
            {tAdmin("lateFlags", { late: flagCounts.lateReports, monthly: flagCounts.missingMonthly })}
          </p>
        </section>

        <TrialQueueCard requests={queues.trialRequests} upcoming={queues.trialsUpcoming} needDecision={queues.trialsNeedDecision} />
      </div>

      <AnnouncementsWidget academyId={user.academyId} timeZone={viewerZone} />
      <ActivitySummary user={user} now={now} query={params} />

      <SessionsCalendar
        title={tAdmin("weekTitle")}
        subtitle={tAdmin("calendarSubtitle")}
        view={view}
        weekStart={period.weekStart}
        month={month}
        monthDays={period.grid?.days ?? null}
        sessions={calendar.sessions}
        now={now}
        timeZone={viewerZone}
        locale={locale}
        basePath="/supervisor"
        sessionHref={(session) => `/admin/sessions/${session.id}`}
        show="both"
        scheduleHref="/admin/sessions"
        scheduleLabel={tAdmin("dispatchViewAll")}
        exportName="zarabicschool-sessions"
      />
    </DashboardShell>
  );
}
