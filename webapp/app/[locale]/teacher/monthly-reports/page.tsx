import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "../../../../i18n/navigation";

import DashboardShell from "../../../_components/dashboard-shell";
import MonthNav from "../../../_components/performance/month-nav";
import TeacherReportsTabs from "../../../_components/reports/teacher-reports-tabs";
import EmptyState from "../../../_components/ui/empty-state";
import Icon from "../../../_components/ui/icon";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { currentMonthKey, formatMonthLabel, isValidMonthKey, monthlySubmissionOpen, previousMonthKey } from "../../../../lib/reports/month-key";
import { eligibleMonthlyStudents } from "../../../../lib/reports/monthly";
import { isSession1ReportsReady } from "../../../../lib/reports/session1-ready";
import PageHeader from "../../../_components/ui/page-header";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";

export async function generateMetadata() {
  const t = await getTranslations("teacherMonthly");
  return { title: `${t("title")} | Zarabicschool` };
}

/**
 * Teacher monthly reports (Session 1 — CONTEXT §9, PROPOSAL until confirmed):
 * list of the eligible (teacher, student) pairs for the selected month — students
 * with at least one session with this teacher in that month — with each report's
 * state (submitted / missing). No money, no attendance, no approval gate.
 */
export default async function TeacherMonthlyReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tHub] = await Promise.all([getTranslations("teacherMonthly"), getTranslations("teacherReportsHub")]);
  const { month } = await searchParams;
  const ready = await isSession1ReportsReady();

  const currentMonth = currentMonthKey(user.timezone || "Africa/Cairo");
  const monthKey = month && isValidMonthKey(month) && month <= currentMonth ? month : previousMonthKey(currentMonth);

  if (!ready) {
    return (
      <DashboardShell role={user.role} userName={user.displayName}>
        <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
        <EmptyState icon="hourglass_top" title={t("pendingTitle")} description={t("pendingText")} />
      </DashboardShell>
    );
  }

  const teacher = await prisma.teacher.findUniqueOrThrow({
    where: { userId: user.id },
    select: { id: true, academyId: true },
  });

  const [eligible, submitted] = await Promise.all([
    eligibleMonthlyStudents(teacher.id, monthKey),
    prisma.monthlyReport.findMany({
      where: { teacherId: teacher.id, monthKey },
      select: { studentId: true, submittedAt: true },
    }),
  ]);
  const submittedByStudent = new Map(submitted.map((row) => [row.studentId, row.submittedAt]));
  const missing = eligible.filter((student) => !submittedByStudent.has(student.studentId));
  // New reports only during the first 7 days of the following month (owner 2026-12-06).
  const windowOpen = monthlySubmissionOpen(monthKey, user.timezone || "Africa/Cairo");

  const monthName = formatMonthLabel(monthKey, locale === "en" ? "en" : "ar");
  const submittedFormat = localeDateTimeFormat(locale, { timeZone: user.timezone, dateStyle: "medium", timeStyle: "short" });

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={tHub("title")} subtitle={t("subtitle")} />
      <TeacherReportsTabs active="monthly" t={tHub} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-title-md font-bold text-primary">{monthName}</p>
        <MonthNav month={monthKey} basePath="/teacher/monthly-reports" max={currentMonth} labels={{ previous: t("previousMonth"), next: t("nextMonth"), nav: t("monthNav") }} />
      </div>

      <p role="status" className="rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 text-body-sm text-on-surface">
        {missing.length > 0 && !windowOpen ? t("windowClosed", { count: missing.length }) : t("windowHint")}
      </p>

      <section className="flex flex-col gap-2" aria-labelledby="monthly-students">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="monthly-students" className="text-title-md font-bold text-primary">{t("listTitleMonth", { month: monthName })}</h2>
          {eligible.length ? <span className="text-label-md text-on-surface-variant tabular-nums">{t("progress", { sent: eligible.length - missing.length, total: eligible.length })}</span> : null}
        </div>
        {eligible.length === 0 ? (
          <EmptyState icon="event_busy" title={t("emptyTitle")} description={t("emptyText")} />
        ) : (
          <ul className="z-card flex flex-col divide-y divide-outline-variant rounded-xl">
            {eligible.map((student) => {
              const submittedAt = submittedByStudent.get(student.studentId);
              return (
                <li key={student.studentId} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-on-primary">
                      {student.displayName.trim().slice(0, 1).toUpperCase() || "?"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-body-md font-semibold text-on-surface">{student.displayName}</p>
                      {submittedAt ? (
                        <p className="text-label-md text-on-surface-variant tabular-nums">{t("submittedOn", { time: submittedFormat.format(submittedAt) })}</p>
                      ) : (
                        <p className="text-label-md font-semibold text-warning">{windowOpen ? t("missingChip") : t("closedRow")}</p>
                      )}
                    </div>
                  </div>
                  {submittedAt || windowOpen ? (
                    <Link href={`/teacher/monthly-reports/${student.studentId}?month=${monthKey}`} className={`btn min-h-11 px-3 ${submittedAt ? "btn-soft" : "btn-primary"}`}>
                      <Icon name="edit_note" size={16} />
                      {submittedAt ? t("viewEdit") : t("writeReport")}
                    </Link>
                  ) : (
                    <Link href="/complaints/new" className="btn btn-outline min-h-11 px-3">
                      <Icon name="support_agent" size={16} />
                      {t("contactAcademy")}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}
