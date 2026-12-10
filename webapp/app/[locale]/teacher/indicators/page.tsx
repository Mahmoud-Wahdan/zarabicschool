import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import MonthNav from "../../../_components/performance/month-nav";
import TeacherReportsTabs from "../../../_components/reports/teacher-reports-tabs";
import EmptyState from "../../../_components/ui/empty-state";
import Icon from "../../../_components/ui/icon";
import { requireRole } from "../../../../lib/dal";
import { formatMonthLabel } from "../../../../lib/reports/month-key";
import { getTeacherIndicators, parseMonthParam } from "../../../../lib/performance/teacher-indicators";
import { prisma } from "../../../../lib/prisma";
import { formatDateTime } from "../../../../lib/schedules/display";
import PageHeader from "../../../_components/ui/page-header";

export async function generateMetadata() {
  const t = await getTranslations("performance");
  return { title: `${t("teacherTitle")} | Zarabicschool` };
}

/**
 * S-11 / D7: the signed-in teacher's OWN indicators for a month, with the underlying
 * data (start, first platform click, first report submission). Labelled
 * "indicator"; no other teacher, no combined score.
 */
export default async function TeacherIndicatorsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tHub] = await Promise.all([getTranslations("performance"), getTranslations("teacherReportsHub")]);
  const timeZone = user.timezone || "Africa/Cairo";
  const month = parseMonthParam((await searchParams).month, new Date(), timeZone);
  const teacher = await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } });
  const data = teacher ? await getTeacherIndicators(user.academyId, teacher.id, month, timeZone) : null;
  const time = (value: Date | null) => (value ? formatDateTime(value, timeZone, locale, { hour: "2-digit", minute: "2-digit" }) : t("noClick"));
  const groups: { title: string; rows: [string, string | number][] }[] = data
    ? [
        { title: t("groupClasses"), rows: [
          [t("sessionsHeld"), data.sessionsHeld],
          [t("joinedViaPlatform"), t("ofCount", { value: data.sessionsHeld - data.noClick, total: data.sessionsHeld })],
          [t("lateStarts"), data.lateStarts],
        ] },
        { title: t("groupReports"), rows: [
          [t("reportsOnTime"), t("ofCount", { value: data.reportsOnTime, total: data.reportsExpected })],
          [t("reportsLate"), data.reportsLate],
          [t("reportsMissing"), data.reportsMissing],
        ] },
        { title: t("groupMonthly"), rows: [[t("monthlyReports"), data.monthlyReportsSubmitted]] },
      ]
    : [];
  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={tHub("title")} subtitle={t("teacherSubtitle")} />
      <TeacherReportsTabs active="indicators" t={tHub} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-title-md font-bold text-primary">{formatMonthLabel(month, locale === "en" ? "en" : "ar")}</p>
        <MonthNav month={month} basePath="/teacher/indicators" labels={{ previous: t("previousMonth"), next: t("nextMonth"), nav: t("monthNav") }} />
      </div>
      <details className="group">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-label-md font-semibold text-secondary">
          <Icon name="info" size={18} />
          {t("howWeCount")}
          <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-1 flex max-w-3xl flex-col gap-1 text-body-sm text-on-surface-variant">
          <p>{t("rules")}</p>
          <p>{t("countedAfterEnd")}</p>
        </div>
      </details>
      {!data || data.sessionsHeld === 0 ? (
        <EmptyState icon="insights" title={t("empty")} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {groups.map((group) => (
              <section key={group.title} className="z-card rounded-xl p-4" aria-label={group.title}>
                <h2 className="text-title-md font-semibold text-primary">{group.title}</h2>
                <dl className="mt-2 flex flex-col divide-y divide-outline-variant">
                  {group.rows.map(([label, value]) => (
                    <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                      <dt className="text-body-sm text-on-surface-variant">{label}</dt>
                      <dd className="text-title-md font-bold tabular-nums text-primary">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
          <section aria-labelledby="indicator-details">
            <h2 id="indicator-details" className="mb-2 text-title-md font-semibold text-primary">{t("detailsTitle")}</h2>
            <ul className="z-card flex flex-col divide-y divide-outline-variant rounded-xl">
              {data.details.map((detail) => (
                <li key={detail.id} className="grid gap-1 px-4 py-3 sm:grid-cols-3 sm:items-center sm:gap-3">
                  <span className="text-body-md font-semibold text-on-surface tabular-nums">{formatDateTime(detail.scheduledStart, timeZone, locale)}</span>
                  <span className={`text-body-sm tabular-nums ${detail.lateStart ? "font-semibold text-error" : "text-on-surface-variant"}`}>
                    <span className="sm:sr-only">{t("colFirstClick")}: </span>
                    {time(detail.firstClickAt)}
                    {detail.lateStart ? ` · ${t("late")}` : ""}
                  </span>
                  <span className="text-body-sm text-on-surface-variant">
                    <span className="sm:sr-only">{t("colReports")}: </span>
                    {t("reportsCell", { onTime: detail.reportsOnTime, late: detail.reportsLate, missing: detail.reportsMissing })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </DashboardShell>
  );
}
