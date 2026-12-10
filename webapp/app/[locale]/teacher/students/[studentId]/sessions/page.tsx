import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../../../_components/dashboard-shell";
import TeacherSessionCard, { type SessionCardCopy } from "../../../../../_components/sessions/teacher-session-card";
import Icon from "../../../../../_components/ui/icon";
import PageHeader from "../../../../../_components/ui/page-header";
import { Link } from "../../../../../../i18n/navigation";
import { requireRole } from "../../../../../../lib/dal";
import { getTeacherRosterReportStatuses } from "../../../../../../lib/reports/roster-status";
import { localeDateTimeFormat } from "../../../../../../lib/schedules/display";
import { getJoinWindowMinutes } from "../../../../../../lib/sessions/join-window";
import { getTeacherStudentHistory, parseHistoryFilters, type HistoryFilters } from "../../../../../../lib/sessions/teacher-schedule";

/**
 * One student's sessions with the signed-in teacher (owner, 2026-12-09): upcoming and previous, regular,
 * trial and makeup, with date/status filters and pagination. Access is checked on the server: a student
 * who never had a session with this teacher is a 404, and only this student's roster row is loaded.
 */
const STATUSES = ["SCHEDULED", "COMPLETED", "MISSED", "CANCELLED"] as const;

export default async function TeacherStudentSessionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tSessions, tTrial, tLifecycle, tDashboard] = await Promise.all([
    getTranslations("sessions.studentHistory"),
    getTranslations("sessions"),
    getTranslations("trial"),
    getTranslations("sessionLifecycle"),
    getTranslations("dashboard"),
  ]);
  const copy: SessionCardCopy = { t: tSessions, tTrial, tLifecycle, tDashboard };
  const { studentId } = await params;
  const filters = parseHistoryFilters(await searchParams);
  const now = new Date();
  const history = await getTeacherStudentHistory(user, studentId, filters, now, user.timezone);
  if (!history) notFound();

  const [joinWindowMinutes, reportStatuses] = await Promise.all([
    getJoinWindowMinutes(user.academyId),
    getTeacherRosterReportStatuses(user.id, user.academyId, history.sessions.map((session) => session.id)),
  ]);
  const base = `/teacher/students/${history.student.id}/sessions`;
  const href = (patch: Partial<HistoryFilters>) => {
    const next = { ...filters, page: 1, ...patch };
    const query = new URLSearchParams();
    if (next.when !== "upcoming") query.set("when", next.when);
    if (next.date) query.set("date", next.date);
    if (next.status) query.set("status", next.status);
    if (next.page > 1) query.set("page", String(next.page));
    const text = query.toString();
    return text ? `${base}?${text}` : base;
  };
  const dayFormat = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const tab = (when: HistoryFilters["when"]) => {
    const active = !filters.date && filters.when === when;
    return (
      <Link
        href={href({ when, date: null })}
        aria-current={active ? "page" : undefined}
        className={`btn min-h-10 flex-1 px-4 sm:flex-none ${active ? "btn-primary" : "btn-soft"}`}
      >
        {t(when)}
      </Link>
    );
  };

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <Link href="/teacher/sessions" className="btn btn-soft mb-3 min-h-10 px-3">
        <Icon name={locale === "ar" ? "chevron_right" : "chevron_left"} size={18} />
        <span>{t("back")}</span>
      </Link>
      <PageHeader title={t("title", { name: history.student.name })} subtitle={t("subtitle")} />

      <div className="mt-4 flex gap-2" role="navigation">
        {tab("upcoming")}
        {tab("previous")}
      </div>

      <form method="get" className="z-card mt-3 grid gap-3 rounded-xl p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        {filters.when !== "upcoming" ? <input type="hidden" name="when" value={filters.when} /> : null}
        <label className="flex flex-col gap-1 text-label-md text-on-surface-variant">
          {t("filterDate")}
          <input type="date" name="date" defaultValue={filters.date ?? ""} className="z-input w-full" />
        </label>
        <label className="flex flex-col gap-1 text-label-md text-on-surface-variant">
          {t("filterStatus")}
          <select name="status" defaultValue={filters.status ?? ""} className="z-input w-full">
            <option value="">{t("allStatuses")}</option>
            {STATUSES.map((status) => <option key={status} value={status}>{tSessions(`statuses.${status}`)}</option>)}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-primary flex-1 sm:flex-none">
            <Icon name="search" size={16} />
            <span>{t("apply")}</span>
          </button>
          {filters.date || filters.status ? (
            <Link href={href({ date: null, status: null })} className="btn btn-outline flex-1 sm:flex-none">
              <Icon name="autorenew" size={16} />
              <span>{t("reset")}</span>
            </Link>
          ) : null}
        </div>
      </form>

      <div className="mt-5 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-headline-sm font-bold text-primary">
          {filters.date ? t("dateResults", { date: dayFormat.format(new Date(`${filters.date}T12:00:00Z`)) }) : t(filters.when)}
        </h2>
        <span className="text-body-sm text-on-surface-variant">{t("total", { count: history.total })}</span>
      </div>

      {history.sessions.length ? (
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {history.sessions.map((session) => (
            <TeacherSessionCard
              key={session.id}
              session={session}
              now={now}
              timeZone={user.timezone}
              locale={locale}
              joinWindowMinutes={joinWindowMinutes}
              reportStatuses={reportStatuses}
              copy={copy}
              showStudentLinks={false}
              showDate
            />
          ))}
        </div>
      ) : (
        <p className="z-card mt-3 rounded-xl p-5 text-body-sm text-on-surface-variant">{t("empty")}</p>
      )}

      {history.pageCount > 1 ? (
        <nav className="mt-4 flex items-center justify-between gap-3" aria-label={t("pageOf", { page: history.page, count: history.pageCount })}>
          {history.page > 1 ? (
            <Link href={href({ page: history.page - 1 })} className="btn btn-soft min-h-10 px-3">{t("prevPage")}</Link>
          ) : <span />}
          <span className="text-body-sm text-on-surface-variant tabular-nums">{t("pageOf", { page: history.page, count: history.pageCount })}</span>
          {history.page < history.pageCount ? (
            <Link href={href({ page: history.page + 1 })} className="btn btn-soft min-h-10 px-3">{t("nextPage")}</Link>
          ) : <span />}
        </nav>
      ) : null}
    </DashboardShell>
  );
}
