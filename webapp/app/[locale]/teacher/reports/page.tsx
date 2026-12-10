import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import TeacherReportsTabs from "../../../_components/reports/teacher-reports-tabs";
import EmptyState from "../../../_components/ui/empty-state";
import Icon from "../../../_components/ui/icon";
import PageHeader from "../../../_components/ui/page-header";
import { Link } from "../../../../i18n/navigation";
import { requireRole } from "../../../../lib/dal";
import { getTeacherReportsToWrite } from "../../../../lib/dashboard/teacher-overview";
import { prisma } from "../../../../lib/prisma";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";

export async function generateMetadata() {
  const t = await getTranslations("teacherReportsHub");
  return { title: `${t("title")} | Zarabicschool` };
}

/**
 * Reports · To write (teacher audit 2026-12-09, owner 2026-12-10): every session report the
 * teacher still owes — missing, sent back or reopened — oldest first, each opening its form.
 * The same list as the home card, without its six-item limit.
 */
export default async function TeacherReportsPage() {
  const user = await requireRole("TEACHER");
  const [locale, t, tDashboard] = await Promise.all([getLocale(), getTranslations("teacherReportsHub"), getTranslations("dashboard")]);
  const teacher = await prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } });
  const items = teacher ? await getTeacherReportsToWrite(teacher.id, new Date()) : [];
  const zone = user.timezone || "Africa/Cairo";
  const when = localeDateTimeFormat(locale, { timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const subjectName = (subject: { nameAr: string; nameEn: string }) => (locale === "ar" ? subject.nameAr : subject.nameEn);

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <TeacherReportsTabs active="toWrite" t={t} />

      <section className="z-card rounded-xl p-4 sm:p-6" aria-labelledby="reports-to-write">
        <h2 id="reports-to-write" className="text-title-md font-semibold text-primary">{t("toWriteCount", { count: items.length })}</h2>
        {items.length ? (
          <ul className="mt-2 -mx-2 flex flex-col divide-y divide-outline-variant">
            {items.map((item) => (
              <li key={`${item.sessionId}:${item.studentId}`}>
                <Link
                  href={`/teacher/sessions/${item.sessionId}/report?studentId=${item.studentId}`}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-lg px-2 py-3 hover:bg-surface-container-low"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body-md font-semibold text-on-surface">{item.studentName} · {subjectName(item.subject)}</span>
                    <span className="block text-label-md text-on-surface-variant tabular-nums">{when.format(item.scheduledStart)}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className={`badge ${item.state === "rejected" ? "badge--danger" : item.state === "reopened" ? "badge--info" : "badge--pending"}`}>
                      {item.state === "rejected" ? tDashboard("teacher.reportRejected") : item.state === "reopened" ? tDashboard("teacher.reportReopened") : tDashboard("teacher.reportMissing")}
                    </span>
                    <Icon name={locale === "ar" ? "chevron_left" : "chevron_right"} size={18} className="text-on-surface-variant" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon="task_alt" title={t("allDone")} />
        )}
      </section>
    </DashboardShell>
  );
}
