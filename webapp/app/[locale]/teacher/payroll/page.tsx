import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import EmptyState from "../../../_components/ui/empty-state";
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
            session: { select: { id: true, scheduledStart: true, subject: { select: { nameAr: true, nameEn: true } } } },
          },
        }),
        getTeacherEarningsSummary(user.academyId, teacher.id, new Date(), user.timezone || "Africa/Cairo"),
      ])
    : [[], null];
  // Batch 5 B5-23 (Q15): the teacher's own earnings inquiries with their history.
  const inquiryRows = teacher ? await listEarningsInquiries({ academyId: user.academyId, teacherId: teacher.id }) : [];
  const inquiryTime = localeDateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { timeZone: user.timezone, dateStyle: "short", timeStyle: "short" });
  const inquiries: InquiryView[] = inquiryRows.map((row) => ({
    id: row.id,
    status: row.status as InquiryView["status"],
    entryLabel: `${t(`entryType.${row.payrollLedger.entryType}`)} · ${inquiryTime.format(row.payrollLedger.createdAt)}`,
    events: row.events.map((event) => ({ id: event.id, eventType: event.eventType, actorRole: event.actorRole, message: event.message, at: inquiryTime.format(event.createdAt) })),
  }));
  const currencies = summary?.currencies ?? [];
  const pendingWithoutRate = summary?.pendingWithoutRate ?? 0;

  const subjectName = (subject: { nameAr: string; nameEn: string }) => (locale === "ar" ? subject.nameAr : subject.nameEn);

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("teacherTitle")} subtitle={t("teacherSubtitle")} />

      <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {currencies.map(({ currency, balanceMinor, pendingMinor }) => (
          <div key={currency} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
            <h2 className="text-sm font-semibold text-primary">{t("balanceLabel")} ({currency})</h2>
            <p className="mt-2 text-2xl font-bold">{formatMoney(balanceMinor, currency, locale)}</p>
            {pendingMinor ? (
              <p className="mt-1 text-label-sm text-on-surface-variant">
                {t("pendingLabel")}: {formatMoney(pendingMinor, currency, locale)}
              </p>
            ) : null}
          </div>
        ))}
        {currencies.length === 0 ? (
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 sm:col-span-2 lg:col-span-3">
            <EmptyState icon="payments" title={t("balanceLabel")} description={t("emptyLedger")} />
          </div>
        ) : null}
      </section>
      {pendingWithoutRate > 0 ? (
        <p className="mt-3 text-body-sm text-on-surface-variant">{t("pendingRateUnavailable")}</p>
      ) : null}

      <section className="mt-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <h2 className="font-semibold text-primary">{t("ledgerTitle")}</h2>
        {entries.length === 0 ? (
          <p className="mt-3 text-body-sm text-on-surface-variant">{t("emptyLedger")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-start text-sm">
              <thead className="border-b border-outline-variant text-label-sm text-on-surface-variant">
                <tr>
                  <th className="px-3 py-2 text-start">{t("colDate")}</th>
                  <th className="px-3 py-2 text-start">{t("colType")}</th>
                  <th className="px-3 py-2 text-start">{t("colAmount")}</th>
                  <th className="px-3 py-2 text-start">{t("colSession")}</th>
                  <th className="px-3 py-2 text-start">{t("colMinutes")}</th>
                  <th className="px-3 py-2 text-start">{t("colReason")}</th>
                  <th className="px-3 py-2 text-start">{t("colCreated")}</th>
                  <th className="px-3 py-2 text-start"><span className="sr-only">{t("colInquiry")}</span></th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id} className="border-b border-outline-variant last:border-0">
                    <td className="px-3 py-3 text-on-surface-variant">
                      {localeDateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", { timeZone: user.timezone, dateStyle: "short", timeStyle: "short" }).format(entry.createdAt)}
                    </td>
                    <td className="px-3 py-3">{t(`entryType.${entry.entryType}`)}{entry.entryType === "ADMIN_ADJUSTMENT" && entryCategory(entry) !== "UNCATEGORIZED" ? <span className="block text-label-sm text-on-surface-variant">{t(`category.${entryCategory(entry)}`)}</span> : null}</td>
                    <td className="px-3 py-3 font-semibold">{formatMoney(entry.amountMinor, entry.currency, locale)}</td>
                    <td className="px-3 py-3">
                      {entry.session
                        ? `${subjectName(entry.session.subject)} · ${formatSessionDateTime(entry.session.scheduledStart, user.timezone, locale)}`
                        : "—"}
                    </td>
                    <td className="px-3 py-3">{entry.minutesCredited ?? "—"}</td>
                    <td className="px-3 py-3 text-on-surface-variant">{entry.reason ?? "—"}</td>
                    <td className="px-3 py-3 text-on-surface-variant">{entry.createdById ? t("adminTitle") : t("system")}</td>
                    <td className="px-3 py-3"><OpenInquiryButton payrollLedgerId={entry.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-6">
        <InquiryList inquiries={inquiries} viewer="TEACHER" />
      </div>
    </DashboardShell>
  );
}
