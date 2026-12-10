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
 * Teacher home money line (owner, 2026-12-10; teacher audit T-002/T-003): only what is due now,
 * one amount per currency (never added across currencies), with the payout status and a link
 * to My earnings, where every other figure lives with one definition.
 * `t` is the page's `dashboard` translator.
 */
export default function TeacherEarnings({
  currencies,
  status,
  locale,
  t,
}: {
  currencies: TeacherCurrencySummary[];
  status: TeacherPaymentStatus;
  locale: string;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  return (
    <section className="z-card rounded-xl p-4 sm:p-6" aria-labelledby="teacher-earnings">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="teacher-earnings" className="text-title-md font-semibold text-primary">{t("teacher.home.dueTitle")}</h2>
        <span className={`badge ${statusTone[status]}`}>{t(`teacher.earnings.status.${status}`)}</span>
      </div>
      {currencies.length ? (
        <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {currencies.map((row) => (
            <li key={row.currency} className="text-headline-md font-bold text-primary tabular-nums">
              <bdi>{formatMoney(row.balanceMinor, row.currency, locale)}</bdi>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-body-md text-on-surface-variant">{t("teacher.earnings.empty")}</p>
      )}
      <Link href="/teacher/payroll" className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-label-md font-semibold text-secondary underline-offset-2 hover:underline">
        <Icon name="receipt_long" size={18} />
        {t("teacher.home.dueLink")}
      </Link>
    </section>
  );
}
