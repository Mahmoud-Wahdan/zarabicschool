import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import EmptyState from "../../../_components/ui/empty-state";
import Icon from "../../../_components/ui/icon";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { entryCategory } from "../../../../lib/payroll/adjustments";
import { getTeacherEarningsSummary } from "../../../../lib/payroll/teacher-summary";
import { formatMoney } from "../../../../lib/payments/format";
import { formatSessionDateTime, localeDateTimeFormat } from "../../../../lib/schedules/display";
import PageHeader from "../../../_components/ui/page-header";
import { InquiryList, OpenInquiryButton, type InquiryView } from "../../../_components/payroll/earnings-inquiries";
import { listEarningsInquiries } from "../../../../lib/payroll/inquiries";

export async function generateMetadata() {
  const t = await getTranslations("payroll");
  return { title: `${t("teacherTitle")} | Zarabicschool` };
}

/**
 * Teacher payroll (own data only): approved earnings per currency from the
 * append-only PayrollLedger, the pending-approval estimate (uncredited sessions ×
 * the effective rate), and the ledger history. Supervisor/Admin amounts never
 * appear here to anyone else, and the teacher never sees other teachers' rows.
 */
export default async function TeacherPayrollPage() {
  const user = await requireRole("TEACHER");
  const [t, locale] = await Promise.all([getTranslations("payroll"), getLocale()]);
  const teacher = await prisma.teacher.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  // Balances come from the whole ledger (summed in the database); the history table
  // below lists the latest 100 rows only.
  const [entries, summary] = teacher
    ? await Promise.all([
        prisma.payrollLedger.findMany({
          where: { academyId: user.academyId, teacherId: teacher.id },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true,
            entryType: true,
            amountMinor: true,
            currency: true,
            minutesCredited: true,
            hourlyRateSnapshotMinor: true,
            reason: true,
            adjustmentCategory: true,
            reportId: true,
            createdById: true,
            createdAt: true,
            session: { select: { id: true, scheduledStart: true, subject: { select: { nameAr: true, nameEn: true } }, students: { select: { student: { select: { user: { select: { displayName: true } } } } } } } },
          },
        }),
        getTeacherEarningsSummary(user.academyId, teacher.id, new Date(), user.timezone || "Africa/Cairo"),
      ])
    : [[], null];
  // Batch 5 B5-23 (Q15): the teacher's own earnings inquiries with their history.
  const inquiryRows = teacher ? await listEarningsInquiries({ academyId: user.academyId, teacherId: teacher.id }) : [];
  const inquiryTime = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone, dateStyle: "short", timeStyle: "short" });
  const inquiries: InquiryView[] = inquiryRows.map((row) => ({
    id: row.id,
    status: row.status as InquiryView["status"],
    entryLabel: `${t(`entryType.${row.payrollLedger.entryType}`)} · ${inquiryTime.format(row.payrollLedger.createdAt)}`,
    events: row.events.map((event) => ({ id: event.id, eventType: event.eventType, actorRole: event.actorRole, message: event.message, at: inquiryTime.format(event.createdAt) })),
  }));
  const currencies = summary?.currencies ?? [];
  const pendingWithoutRate = summary?.pendingWithoutRate ?? 0;

  const subjectName = (subject: { nameAr: string; nameEn: string }) => (locale === "ar" ? subject.nameAr : subject.nameEn);
  const zone = user.timezone || "Africa/Cairo";
  const monthFormat = localeDateTimeFormat(locale, { timeZone: zone, month: "long", year: "numeric" });
  const shortDate = localeDateTimeFormat(locale, { timeZone: zone, day: "numeric", month: "short" });
  const fullDate = localeDateTimeFormat(locale, { timeZone: zone, dateStyle: "medium", timeStyle: "short" });
  const separator = locale === "ar" ? "، " : ", ";
  const months = new Map<string, typeof entries>();
  for (const entry of entries) {
    const label = monthFormat.format(entry.createdAt);
    months.set(label, [...(months.get(label) ?? []), entry]);
  }

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("teacherTitle")} subtitle={t("teacherSubtitle")} />

      {currencies.length ? (
        currencies.map((row) => (
          <section key={row.currency} className="z-card rounded-xl p-4 sm:p-6" aria-label={`${t("dueNow")} (${row.currency})`}>
            <p className="text-label-md font-semibold text-on-surface-variant">{t("dueNow")}</p>
            <p className="text-headline-md font-bold text-primary tabular-nums"><bdi>{formatMoney(row.balanceMinor, row.currency, locale)}</bdi></p>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-outline-variant pt-3 sm:grid-cols-3">
              {([
                [t("addedThisMonth"), row.monthEarnedMinor],
                [t("paidToDate"), row.paidMinor],
                [t("awaitingApproval"), row.pendingMinor],
              ] as const).map(([label, amount]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 sm:flex-col sm:items-start sm:gap-0.5">
                  <dt className="text-body-sm text-on-surface-variant">{label}</dt>
                  <dd className="text-title-md font-semibold text-on-surface tabular-nums"><bdi>{formatMoney(amount, row.currency, locale)}</bdi></dd>
                </div>
              ))}
            </dl>
            {pendingWithoutRate > 0 ? <p className="mt-3 text-body-sm text-on-surface-variant">{t("pendingRateUnavailable")}</p> : null}
          </section>
        ))
      ) : (
        <div className="z-card rounded-xl p-5">
          <EmptyState icon="payments" title={t("dueNow")} description={t("emptyLedger")} />
        </div>
      )}

      <section aria-labelledby="earnings-history" className="flex flex-col gap-3">
        <h2 id="earnings-history" className="text-title-md font-semibold text-primary">{t("ledgerTitle")}</h2>
        {entries.length === 0 ? (
          <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{t("emptyLedger")}</p>
        ) : (
          [...months.entries()].map(([month, rows]) => (
            <div key={month} className="flex flex-col gap-2">
              <h3 className="text-label-md font-semibold text-on-surface-variant">{month}</h3>
              <ul className="z-card flex flex-col divide-y divide-outline-variant rounded-xl">
                {rows.map((entry) => {
                  const negative = Number(entry.amountMinor) < 0;
                  const students = entry.session?.students.map((row) => row.student.user.displayName).join(separator);
                  const category = entry.entryType === "ADMIN_ADJUSTMENT" && entryCategory(entry) !== "UNCATEGORIZED" ? t(`category.${entryCategory(entry)}`) : null;
                  return (
                    <li key={entry.id}>
                      <details className="group">
                        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-surface-container-low">
                          <span className="min-w-0">
                            <span className="block truncate text-body-md font-semibold text-on-surface">
                              {t(`entryType.${entry.entryType}`)}
                              {entry.session ? ` · ${subjectName(entry.session.subject)}${students ? ` · ${students}` : ""}` : category ? ` · ${category}` : ""}
                            </span>
                            <span className="block text-label-md text-on-surface-variant tabular-nums">
                              {entry.session ? shortDate.format(entry.session.scheduledStart) : shortDate.format(entry.createdAt)}
                              {entry.minutesCredited ? ` · ${t("minutesValue", { count: entry.minutesCredited })}` : ""}
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <span className={`whitespace-nowrap text-body-md font-bold tabular-nums ${negative ? "text-error" : "text-on-surface"}`}>
                              <bdi>{formatMoney(entry.amountMinor, entry.currency, locale)}</bdi>
                            </span>
                            <Icon name="expand_more" size={18} className="text-on-surface-variant transition-transform group-open:rotate-180" />
                          </span>
                        </summary>
                        <div className="flex flex-col gap-2 border-t border-outline-variant bg-surface-container-low/50 px-4 py-3 text-body-sm text-on-surface-variant">
                          <p className="tabular-nums">{fullDate.format(entry.createdAt)}</p>
                          {entry.session ? <p className="tabular-nums">{formatSessionDateTime(entry.session.scheduledStart, zone, locale)}</p> : null}
                          {entry.reason ? <p className="text-on-surface"><bdi>{entry.reason}</bdi></p> : null}
                          <OpenInquiryButton payrollLedgerId={entry.id} />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>

      <InquiryList inquiries={inquiries} viewer="TEACHER" />
    </DashboardShell>
  );
}
