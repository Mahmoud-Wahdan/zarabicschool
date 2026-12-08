import { getTranslations } from "next-intl/server";

import { Link } from "../../../i18n/navigation";
import { formatMoney } from "../../../lib/payments/format";
import type { TeacherCurrencySummary, TeacherPaymentStatus } from "../../../lib/payroll/teacher-summary";
import Icon from "../ui/icon";

const statusTone: Record<TeacherPaymentStatus, string> = {
  DUE: "badge--pending",
  AWAITING_APPROVAL: "badge--info",
  SETTLED: "badge--success",
  NONE: "badge--neutral",
};

/**
 * Teacher home, first section (owner, 2026-12-06): the teacher's own money, one row per
 * currency, from the PayrollLedger summary. Amounts are never added across currencies.
 */
export default async function TeacherEarnings({
  currencies,
  status,
  pendingWithoutRate,
  locale,
}: {
  currencies: TeacherCurrencySummary[];
  status: TeacherPaymentStatus;
  pendingWithoutRate: number;
  locale: string;
}) {
  const t = await getTranslations("dashboard.teacher.earnings");
  const hours = new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-GB", { maximumFractionDigits: 1 });
  const money = (amount: number, currency: string) => (
    <span className="tabular-nums" dir="ltr">{formatMoney(amount, currency, locale)}</span>
  );

  return (
    <section className="z-card mb-4 rounded-xl p-4 sm:p-6" aria-labelledby="teacher-earnings">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="teacher-earnings" className="text-title-md font-semibold text-on-surface-variant">{t("title")}</h2>
        <span className={`badge ${statusTone[status]}`}>{t(`status.${status}`)}</span>
      </div>

      {currencies.length ? (
        <div className="mt-3 flex flex-col divide-y divide-outline-variant">
          {currencies.map((row) => (
            <div key={row.currency} className="grid grid-cols-2 gap-x-4 gap-y-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(5,minmax(0,1fr))] lg:items-end">
              <div className="col-span-2 sm:col-span-3 lg:col-span-1">
                <p className="text-label-md text-on-surface-variant">{t("balance")}</p>
                <p className="text-headline-md font-bold text-primary">{money(row.balanceMinor, row.currency)}</p>
              </div>
              <dl className="contents">
                <div>
                  <dt className="text-label-sm text-on-surface-variant">{t("today")}</dt>
                  <dd className="text-title-md font-semibold text-on-surface">{money(row.todayEarnedMinor, row.currency)}</dd>
                  <dd className="text-label-sm text-on-surface-variant tabular-nums">{t("todayHours", { hours: hours.format(row.todayPaidMinutes / 60) })}</dd>
                </div>
                <div>
                  <dt className="text-label-sm text-on-surface-variant">{t("month")}</dt>
                  <dd className="text-title-md font-semibold text-on-surface">{money(row.monthEarnedMinor, row.currency)}</dd>
                  <dd className="text-label-sm text-on-surface-variant tabular-nums">{t("monthHours", { hours: hours.format(row.monthPaidMinutes / 60) })}</dd>
                </div>
                <div>
                  <dt className="text-label-sm text-on-surface-variant">{t("pending")}</dt>
                  <dd className="text-title-md font-semibold text-on-surface">{money(row.pendingMinor, row.currency)}</dd>
                </div>
                <div>
                  <dt className="text-label-sm text-on-surface-variant">{t("paid")}</dt>
                  <dd className="text-title-md font-semibold text-on-surface">{money(row.paidMinor, row.currency)}</dd>
                </div>
                <div>
                  <dt className="text-label-sm text-on-surface-variant">{t("earned")}</dt>
                  <dd className="text-title-md font-semibold text-on-surface">{money(row.earnedMinor, row.currency)}</dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-body-md text-on-surface-variant">{t("empty")}</p>
      )}

      {pendingWithoutRate > 0 ? <p className="mt-3 text-body-sm text-on-surface-variant">{t("rateUnavailable")}</p> : null}

      <Link href="/teacher/payroll" className="mt-4 inline-flex items-center gap-1.5 text-label-md font-semibold text-secondary underline-offset-2 hover:underline">
        <Icon name="receipt_long" size={18} />
        {t("history")}
      </Link>
    </section>
  );
}
