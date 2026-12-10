import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import PageHeader from "../../../_components/ui/page-header";
import AdminPayrollPanel from "../../../_components/payroll/admin-payroll-panel";
import EmptyState from "../../../_components/ui/empty-state";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { formatMoney } from "../../../../lib/payments/format";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";
import { InquiryList, type InquiryView } from "../../../_components/payroll/earnings-inquiries";
import { listEarningsInquiries } from "../../../../lib/payroll/inquiries";

export async function generateMetadata() {
  const t = await getTranslations("payroll");
  return { title: `${t("adminTitle")} | Zarabicschool` };
}

/**
 * Admin payroll management: per-teacher balances by currency (PayrollLedger sums),
 * rate/adjustment/payout forms, and the financial consistency checks — approved
 * attended reports without their ledger rows, and ledger rows without a settled
 * report. Supervisor never reaches this page (server-side ADMIN gate).
 */
export default async function AdminPayrollPage() {
  const user = await requireRole("ADMIN");
  const [t, locale] = await Promise.all([getTranslations("payroll"), getLocale()]);
  const inquiryTime = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone || "Africa/Cairo", dateStyle: "short", timeStyle: "short" });
  const inquiries: InquiryView[] = (await listEarningsInquiries({ academyId: user.academyId })).map((row) => ({
    id: row.id,
    status: row.status as InquiryView["status"],
    teacherName: row.teacher.user.displayName,
    entryLabel: `${t(`entryType.${row.payrollLedger.entryType}`)} · ${formatMoney(row.payrollLedger.amountMinor, row.payrollLedger.currency, locale)} · ${inquiryTime.format(row.payrollLedger.createdAt)}`,
    events: row.events.map((event) => ({ id: event.id, eventType: event.eventType, actorRole: event.actorRole, message: event.message, at: inquiryTime.format(event.createdAt) })),
  }));
  const now = new Date();

  const teachers = await prisma.teacher.findMany({
    where: { academyId: user.academyId },
    orderBy: { user: { displayName: "asc" } },
    select: { id: true, user: { select: { displayName: true } } },
  });
  const teacherNames = new Map(teachers.map((teacher) => [teacher.id, teacher.user.displayName]));

  const [balances, ledger, rates, defaultRateHistory, policyHistory] = await Promise.all([
    prisma.payrollLedger.groupBy({
      by: ["teacherId", "currency"],
      where: { academyId: user.academyId },
      _sum: { amountMinor: true },
    }),
    prisma.payrollLedger.findMany({
      where: { academyId: user.academyId },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: {
        id: true,
        teacherId: true,
        entryType: true,
        amountMinor: true,
        currency: true,
        minutesCredited: true,
        reason: true,
        createdById: true,
        createdAt: true,
      },
    }),
    prisma.teacherRate.findMany({
      where: { academyId: user.academyId },
      orderBy: { effectiveFrom: "desc" },
      select: { id: true, teacherId: true, hourlyRateMinor: true, currency: true, effectiveFrom: true },
    }),
    prisma.academyTeacherRate.findMany({
      where: { academyId: user.academyId },
      orderBy: { effectiveFrom: "desc" },
      select: { id: true, hourlyRateMinor: true, currency: true, effectiveFrom: true },
    }),
    prisma.teacherRatePolicyEvent.findMany({
      where: { academyId: user.academyId },
      orderBy: { effectiveFrom: "desc" },
      select: {
        id: true,
        teacherId: true,
        policyType: true,
        effectiveFrom: true,
        teacherRate: { select: { id: true, hourlyRateMinor: true, currency: true, effectiveFrom: true } },
      },
    }),
  ]);
  const applicableDefaultRate = defaultRateHistory.find((rate) => rate.effectiveFrom <= now) ?? null;
  const latestPolicyByTeacher = new Map<string, (typeof policyHistory)[number]>();
  for (const policy of policyHistory) {
    if (policy.effectiveFrom <= now && !latestPolicyByTeacher.has(policy.teacherId)) {
      latestPolicyByTeacher.set(policy.teacherId, policy);
    }
  }
  const ratesByTeacher = new Map<string, typeof rates>();
  for (const rate of rates) {
    const history = ratesByTeacher.get(rate.teacherId) ?? [];
    history.push(rate);
    ratesByTeacher.set(rate.teacherId, history);
  }
  const policiesByTeacher = new Map<string, typeof policyHistory>();
  for (const policy of policyHistory) {
    const history = policiesByTeacher.get(policy.teacherId) ?? [];
    history.push(policy);
    policiesByTeacher.set(policy.teacherId, history);
  }
  const teachersForPanel = teachers.map((teacher) => {
    const policy = latestPolicyByTeacher.get(teacher.id);
    const customRate = policy?.policyType === "CUSTOM" ? policy.teacherRate : null;
    const currentRate = customRate
      ? { hourlyRateMinor: customRate.hourlyRateMinor, currency: customRate.currency, source: "TEACHER_CUSTOM" as const }
      : applicableDefaultRate
        ? { hourlyRateMinor: applicableDefaultRate.hourlyRateMinor, currency: applicableDefaultRate.currency, source: "ACADEMY_DEFAULT" as const }
        : null;
    return {
      id: teacher.id,
      displayName: teacher.user.displayName,
      currentRate,
      customRates: ratesByTeacher.get(teacher.id) ?? [],
      policyHistory: policiesByTeacher.get(teacher.id) ?? [],
    };
  });
  const currentRateByTeacher = new Map(teachersForPanel.map((teacher) => [teacher.id, teacher.currentRate]));

  // ---- consistency checks -------------------------------------------------
  const settledAttendedReports = await prisma.report.findMany({
    where: { academyId: user.academyId, status: { in: ["APPROVED", "ARCHIVED"] }, attendanceOutcome: "ATTENDED" },
    select: { id: true, sessionId: true, teacher: { select: { user: { select: { displayName: true } } } } },
    take: 500,
  });
  const sessionIds = [...new Set(settledAttendedReports.map((report) => report.sessionId))];
  const [credits, deductions] = await Promise.all([
    prisma.payrollLedger.findMany({
      where: { academyId: user.academyId, entryType: "SESSION_CREDIT", sessionId: { in: sessionIds } },
      select: { sessionId: true },
    }),
    prisma.subscriptionLedger.findMany({
      where: { academyId: user.academyId, entryType: "SESSION_DEDUCTION", reportId: { in: settledAttendedReports.map((report) => report.id) } },
      select: { reportId: true },
    }),
  ]);
  const creditedSessions = new Set(credits.map((credit) => credit.sessionId));
  const deductedReportIds = new Set(deductions.map((entry) => entry.reportId));
  const sessionsWithoutCredit = sessionIds.filter((sessionId) => !creditedSessions.has(sessionId));
  const reportsWithoutDeduction = settledAttendedReports.filter((report) => !deductedReportIds.has(report.id));
  const orphanCredits = await prisma.payrollLedger.findMany({
    where: { academyId: user.academyId, entryType: "SESSION_CREDIT", report: { settledAt: null } },
    select: { id: true, teacherId: true, amountMinor: true, currency: true },
    take: 50,
  });

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("adminTitle")} subtitle={t("adminSubtitle")} />

      <section className="mt-6">
        <h2 className="font-semibold text-primary">{t("balancesTitle")}</h2>
        {balances.length === 0 ? (
          <div className="mt-3">
            <EmptyState icon="payments" title={t("balancesTitle")} description={t("emptyLedger")} />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {balances.map((balance) => (
              <div key={`${balance.teacherId}-${balance.currency}`} className="rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
                <p className="text-sm font-semibold">{teacherNames.get(balance.teacherId)}</p>
                <p className="mt-1 text-lg font-bold">{formatMoney(balance._sum.amountMinor ?? 0, balance.currency, locale)}</p>
                {currentRateByTeacher.get(balance.teacherId) ? (
                  <p className="mt-1 text-label-sm text-on-surface-variant">
                    {t("currentRateLabel")}: {formatMoney(currentRateByTeacher.get(balance.teacherId)!.hourlyRateMinor, currentRateByTeacher.get(balance.teacherId)!.currency, locale)} / {t("hour")}
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-error">{t("ratesTitle")}: —</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="mt-6">
        <AdminPayrollPanel teachers={teachersForPanel} defaultRateHistory={defaultRateHistory} timeZone={user.timezone || "Africa/Cairo"} />
      </div>

      {/* Batch 5 B5-23 (Q15): teacher earnings inquiries — respond and close here; nothing changes pay. */}
      <div className="mt-6">
        <InquiryList inquiries={inquiries} viewer="ADMIN" />
      </div>

      <section className="mt-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <h2 className="font-semibold text-primary">{t("consistencyTitle")}</h2>
        {sessionsWithoutCredit.length === 0 && reportsWithoutDeduction.length === 0 && orphanCredits.length === 0 ? (
          <p className="mt-3 text-body-sm text-on-surface-variant">{t("consistencyOk")}</p>
        ) : (
          <div className="mt-3 space-y-3 text-sm">
            {sessionsWithoutCredit.length > 0 ? (
              <div>
                <p className="font-semibold">{t("consistencyMissingCredit")}</p>
                <ul className="mt-1 list-inside list-disc text-label-sm text-on-surface-variant">
                  {sessionsWithoutCredit.slice(0, 10).map((sessionId) => (
                    <li key={sessionId}>{sessionId}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {reportsWithoutDeduction.length > 0 ? (
              <div>
                <p className="font-semibold">{t("consistencyMissingDeduction")}</p>
                <ul className="mt-1 list-inside list-disc text-label-sm text-on-surface-variant">
                  {reportsWithoutDeduction.slice(0, 10).map((report) => (
                    <li key={report.id}>
                      {report.teacher.user.displayName} · {report.id}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {orphanCredits.length > 0 ? (
              <div>
                <p className="font-semibold">{t("consistencyOrphanCredit")}</p>
                <ul className="mt-1 list-inside list-disc text-label-sm text-on-surface-variant">
                  {orphanCredits.map((credit) => (
                    <li key={credit.id}>
                      {teacherNames.get(credit.teacherId)} · {formatMoney(credit.amountMinor, credit.currency, locale)} · {credit.id}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="mt-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-5">
        <h2 className="font-semibold text-primary">{t("ledgerTitle")}</h2>
        {ledger.length === 0 ? (
          <p className="mt-3 text-body-sm text-on-surface-variant">{t("emptyLedger")}</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[720px] text-start text-sm">
              <thead className="border-b border-outline-variant text-label-sm text-on-surface-variant">
                <tr>
                  <th className="px-3 py-2 text-start">{t("colDate")}</th>
                  <th className="px-3 py-2 text-start">{t("teacherLabel")}</th>
                  <th className="px-3 py-2 text-start">{t("colType")}</th>
                  <th className="px-3 py-2 text-start">{t("colAmount")}</th>
                  <th className="px-3 py-2 text-start">{t("colMinutes")}</th>
                  <th className="px-3 py-2 text-start">{t("colReason")}</th>
                  <th className="px-3 py-2 text-start">{t("colCreated")}</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((entry) => (
                  <tr key={entry.id} className="border-b border-outline-variant last:border-0">
                    <td className="px-3 py-3 text-on-surface-variant">
                      {localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone, dateStyle: "short", timeStyle: "short" }).format(entry.createdAt)}
                    </td>
                    <td className="px-3 py-3">{teacherNames.get(entry.teacherId)}</td>
                    <td className="px-3 py-3">{t(`entryType.${entry.entryType}`)}</td>
                    <td className="px-3 py-3 font-semibold">{formatMoney(entry.amountMinor, entry.currency, locale)}</td>
                    <td className="px-3 py-3">{entry.minutesCredited ?? "—"}</td>
                    <td className="px-3 py-3 text-on-surface-variant">{entry.reason ?? "—"}</td>
                    <td className="px-3 py-3 text-on-surface-variant">{entry.createdById ? t("adminTitle") : t("system")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </DashboardShell>
  );
}
