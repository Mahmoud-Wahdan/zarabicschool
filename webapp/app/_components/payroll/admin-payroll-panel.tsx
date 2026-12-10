"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import { Link } from "../../../i18n/navigation";
import AdjustmentsLedger from "./adjustments-ledger";

import { formatMoney } from "../../../lib/payments/format";
import { parseMajorAmountToMinor } from "../../../lib/payroll/currency";
import { wallClockInputToUtc } from "../../../lib/schedules/recurrence";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
import { useApiError } from "../ui/use-api-error";
import { useStepUp } from "../auth/step-up";

type RateRecord = { id: string; hourlyRateMinor: number; currency: string; effectiveFrom: Date | string };
type PolicyRecord = { id: string; policyType: "CUSTOM" | "ACADEMY_DEFAULT"; effectiveFrom: Date | string };
type CurrentRate = { hourlyRateMinor: number; currency: string; source: "TEACHER_CUSTOM" | "ACADEMY_DEFAULT" };
type TeacherOption = {
  id: string;
  displayName: string;
  currentRate?: CurrentRate | null;
  customRates?: RateRecord[];
  policyHistory?: PolicyRecord[];
};

/**
 * Admin-only payroll mutations: effective-dated hourly rates, signed manual
 * adjustments, and payout records. Every entry lands in the append-only
 * PayrollLedger with the acting Admin as created_by — history is never edited.
 */
export default function AdminPayrollPanel({
  teachers,
  defaultRateHistory = [],
  timeZone,
}: {
  teachers: TeacherOption[];
  defaultRateHistory?: RateRecord[];
  timeZone: string;
}) {
  const t = useTranslations("payroll");
  const locale = useLocale();
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rate, setRate] = useState({ teacherId: "", hourlyRate: "", currency: "EGP", effectiveFrom: "" });
  const [defaultRate, setDefaultRate] = useState({ hourlyRate: "", currency: "EGP", effectiveFrom: "" });
  const [returnEffectiveFrom, setReturnEffectiveFrom] = useState<Record<string, string>>({});
  const [adjustment, setAdjustment] = useState({ teacherId: "", amountMinor: "", currency: "EGP", reason: "", category: "BONUS" });
  // S-12: the ledger list reloads after each new entry.
  const [ledgerVersion, setLedgerVersion] = useState(0);
  // D14: a fine takes money away, a bonus adds it — the Admin types the
  // amount and the category gives the sign; only "other" is typed with its sign.
  const signedAmount = (value: string, category: string) => {
    const amount = Number(value);
    if (category === "FINE") return -Math.abs(amount);
    if (category === "BONUS") return Math.abs(amount);
    return amount;
  };
  const [disbursement, setDisbursement] = useState({ teacherId: "", amountMinor: "", currency: "EGP", reason: "" });

  function formatEffectiveDate(value: Date | string) {
    return localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
      timeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }

  // A5: one Idempotency-Key per distinct ledger entry. A retry of the SAME entry
  // (double click, network error) reuses the key, so the server never writes it
  // twice; changing any field starts a new key.
  const ledgerKeys = useRef(new Map<string, string>());
  function idempotencyKeyFor(url: string, body: unknown) {
    const fingerprint = `${url}|${JSON.stringify(body)}`;
    let key = ledgerKeys.current.get(fingerprint);
    if (!key) {
      key = crypto.randomUUID();
      ledgerKeys.current.set(fingerprint, key);
    }
    return { fingerprint, key };
  }

  // Batch 5 B5-17: manual payroll entries ask for a recent password confirmation.
  const { dialog: stepUpDialog, fetchWithStepUp } = useStepUp();
  const apiError = useApiError();

  async function post(url: string, body: unknown, successMessage: string, idempotent = false) {
    setMessage("");
    setBusy(true);
    const idem = idempotent ? idempotencyKeyFor(url, body) : null;
    try {
      const headers: Record<string, string> = { "content-type": "application/json" };
      if (idem) headers["idempotency-key"] = idem.key;
      let response: Response;
      try {
        response = await fetchWithStepUp(url, { method: "POST", headers, body: JSON.stringify(body) });
      } catch {
        // Network failure: the key is kept, so retrying the same entry is safe.
        setMessage(t("networkError"));
        return false;
      }
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage(apiError(payload, t("actionFailed")));
        return false;
      }
      // Recorded: the next identical entry is a NEW payment and gets a new key.
      if (idem) ledgerKeys.current.delete(idem.fingerprint);
      setMessage(successMessage);
      return true;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {stepUpDialog}
      <section id="teacher-rate-settings" className="z-card scroll-mt-24 rounded-xl p-5">
        <h2 className="font-semibold text-primary">{t("defaultRateTitle")}</h2>
        <p className="mt-1 text-body-sm text-on-surface-variant">{t("defaultRateHistoricalNote")}</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const hourlyRateMinor = parseMajorAmountToMinor(defaultRate.hourlyRate);
            if (hourlyRateMinor === null) {
              setMessage(t("rateInvalid"));
              return;
            }
            if (!window.confirm(t("confirmRateChange"))) return;
            const ok = await post(
              "/api/admin/teacher-rates/default",
              {
                hourlyRateMinor,
                currency: defaultRate.currency,
                effectiveFrom: wallClockInputToUtc(defaultRate.effectiveFrom, timeZone).toISOString(),
              },
              t("defaultRateSaved"),
            );
            if (ok) {
              setDefaultRate({ hourlyRate: "", currency: defaultRate.currency, effectiveFrom: "" });
              router.refresh();
            }
          }}
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={defaultRate.hourlyRate} onChange={(e) => setDefaultRate({ ...defaultRate, hourlyRate: e.target.value })} placeholder={t("defaultRateAmountLabel")} aria-label={t("defaultRateAmountLabel")} className="z-input" />
          <select aria-label={t("currencyLabel")} value={defaultRate.currency} onChange={(e) => setDefaultRate({ ...defaultRate, currency: e.target.value })} className="z-input">
            <option value="EGP">EGP</option>
            <option value="USD">USD</option>
          </select>
          <input required type="datetime-local" value={defaultRate.effectiveFrom} onChange={(e) => setDefaultRate({ ...defaultRate, effectiveFrom: e.target.value })} aria-label={t("defaultRateEffectiveLabel")} className="z-input" />
          <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-50">{t("saveDefaultRate")}</button>
        </form>
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-primary">{t("defaultRateHistoryTitle")}</h3>
          {defaultRateHistory.length ? (
            <ul className="mt-2 space-y-2 text-body-sm">
              {defaultRateHistory.map((item) => (
                <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-outline-variant pb-2 last:border-0">
                  <span>{formatMoney(item.hourlyRateMinor, item.currency, locale)} / {t("hour")}</span>
                  <time dateTime={new Date(item.effectiveFrom).toISOString()} className="text-on-surface-variant">{formatEffectiveDate(item.effectiveFrom)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-body-sm text-on-surface-variant">{t("defaultRateMissing")}</p>
          )}
        </div>
      </section>

      <section className="z-card rounded-xl p-5">
        <h2 className="font-semibold text-primary">{t("ratesTitle")}</h2>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const hourlyRateMinor = parseMajorAmountToMinor(rate.hourlyRate);
            if (hourlyRateMinor === null) {
              setMessage(t("rateInvalid"));
              return;
            }
            if (!window.confirm(t("confirmRateChange"))) return;
            const ok = await post(
              "/api/admin/teacher-rates",
              {
                teacherId: rate.teacherId,
                hourlyRateMinor,
                currency: rate.currency,
                // Read in the Admin's zone, not the browser's (Cairo time-input fix, 2026-10-27).
                effectiveFrom: rate.effectiveFrom ? wallClockInputToUtc(rate.effectiveFrom, timeZone).toISOString() : undefined,
              },
              t("rateCreated"),
            );
            if (ok) {
              setRate({ ...rate, teacherId: "", hourlyRate: "", effectiveFrom: "" });
              router.refresh();
            }
          }}
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select required aria-label={t("teacherLabel")} value={rate.teacherId} onChange={(e) => setRate({ ...rate, teacherId: e.target.value })} className="z-input">
            <option value="">{t("teacherLabel")}</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>
            ))}
          </select>
          <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={rate.hourlyRate} onChange={(e) => setRate({ ...rate, hourlyRate: e.target.value })} placeholder={t("rateAmountLabel")} aria-label={t("rateAmountLabel")} className="z-input" />
          <select aria-label={t("currencyLabel")} value={rate.currency} onChange={(e) => setRate({ ...rate, currency: e.target.value })} className="z-input">
            <option value="EGP">EGP</option>
            <option value="USD">USD</option>
          </select>
          <div className="flex gap-2">
            <input required type="datetime-local" value={rate.effectiveFrom} onChange={(e) => setRate({ ...rate, effectiveFrom: e.target.value })} aria-label={t("rateEffectiveLabel")} className="min-w-0 flex-1 z-input" />
            <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-50">{t("addRate")}</button>
          </div>
        </form>
      </section>

      <section className="z-card rounded-xl p-5">
        <h2 className="font-semibold text-primary">{t("teacherRateManagementTitle")}</h2>
        <div className="mt-4 space-y-4">
          {teachers.map((teacher) => (
            <article key={teacher.id} className="rounded-lg border border-outline-variant p-4">
              <h3 className="font-semibold text-primary">{teacher.displayName}</h3>
              {teacher.currentRate ? (
                <p className="mt-1 text-body-sm text-on-surface-variant">
                  {t("currentRateLabel")}: {formatMoney(teacher.currentRate.hourlyRateMinor, teacher.currentRate.currency, locale)} / {t("hour")} · {t(teacher.currentRate.source === "TEACHER_CUSTOM" ? "sourceCustom" : "sourceAcademyDefault")}
                </p>
              ) : (
                <p className="mt-1 text-body-sm text-error">
                  {t("currentRateMissing")}{" "}
                  <Link href="/admin/payroll#teacher-rate-settings" className="font-semibold underline underline-offset-2">
                    {t("configureTeacherRate")}
                  </Link>
                </p>
              )}
              <h4 className="mt-3 text-label-md font-semibold">{t("customRateHistoryTitle")}</h4>
              {teacher.customRates?.length ? (
                <ul className="mt-1 space-y-1 text-body-sm">
                  {teacher.customRates.map((item) => (
                    <li key={item.id} className="flex flex-wrap justify-between gap-x-4">
                      <span>{formatMoney(item.hourlyRateMinor, item.currency, locale)} / {t("hour")}</span>
                      <time dateTime={new Date(item.effectiveFrom).toISOString()} className="text-on-surface-variant">{formatEffectiveDate(item.effectiveFrom)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-body-sm text-on-surface-variant">{t("noCustomRates")}</p>
              )}
              <h4 className="mt-3 text-label-md font-semibold">{t("policyHistoryTitle")}</h4>
              {teacher.policyHistory?.length ? (
                <ul className="mt-1 space-y-1 text-body-sm">
                  {teacher.policyHistory.map((event) => (
                    <li key={event.id} className="flex flex-wrap justify-between gap-x-4">
                      <span>{t(event.policyType === "CUSTOM" ? "sourceCustom" : "sourceAcademyDefault")}</span>
                      <time dateTime={new Date(event.effectiveFrom).toISOString()} className="text-on-surface-variant">{formatEffectiveDate(event.effectiveFrom)}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-body-sm text-on-surface-variant">{t("noPolicyHistory")}</p>
              )}
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  type="datetime-local"
                  value={returnEffectiveFrom[teacher.id] ?? ""}
                  onChange={(event) => setReturnEffectiveFrom({ ...returnEffectiveFrom, [teacher.id]: event.target.value })}
                  aria-label={`${t("returnEffectiveLabel")} ${teacher.displayName}`}
                  className="z-input min-w-0 flex-1"
                />
                <button
                  type="button"
                  disabled={busy}
                  className="btn btn-outline disabled:opacity-50"
                  onClick={async () => {
                    const effectiveValue = returnEffectiveFrom[teacher.id];
                    if (!effectiveValue) {
                      setMessage(t("rateEffectiveRequired"));
                      return;
                    }
                    if (!window.confirm(t("confirmRateChange"))) return;
                    const ok = await post(
                      "/api/admin/teacher-rates/policy",
                      { teacherId: teacher.id, effectiveFrom: wallClockInputToUtc(effectiveValue, timeZone).toISOString() },
                      t("returnedToDefault"),
                    );
                    if (ok) router.refresh();
                  }}
                >
                  {t("returnToDefault")}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="z-card rounded-xl p-5">
        <h2 className="font-semibold text-primary">{t("adjustmentsTitle")}</h2>
        <p id="adjustment-sign-hint" className="mt-1 text-label-sm text-on-surface-variant">{adjustment.category === "FINE" ? t("signHintFine") : adjustment.category === "OTHER" ? t("amountSignedHint") : t("signHintAdd")}</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await post(
              "/api/payroll/adjustments",
              {
                teacherId: adjustment.teacherId,
                amountMinor: signedAmount(adjustment.amountMinor, adjustment.category),
                currency: adjustment.currency,
                category: adjustment.category,
                reason: adjustment.reason,
              },
              t("adjustmentCreated"),
              true,
            );
            if (ok) {
              setAdjustment({ ...adjustment, teacherId: "", amountMinor: "", reason: "" });
              setLedgerVersion((value) => value + 1);
            }
          }}
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select required aria-label={t("teacherLabel")} value={adjustment.teacherId} onChange={(e) => setAdjustment({ ...adjustment, teacherId: e.target.value })} className="z-input">
            <option value="">{t("teacherLabel")}</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>
            ))}
          </select>
          <select aria-label={t("categoryLabel")} value={adjustment.category} onChange={(e) => setAdjustment({ ...adjustment, category: e.target.value })} className="z-input">
            {["BONUS", "FINE", "OTHER"].map((value) => <option key={value} value={value}>{t(`category.${value}`)}</option>)}
          </select>
          <input required type="number" min={adjustment.category === "OTHER" ? undefined : 1} value={adjustment.amountMinor} onChange={(e) => setAdjustment({ ...adjustment, amountMinor: e.target.value })} placeholder={adjustment.category === "OTHER" ? t("amountSignedPlaceholder") : t("colAmount")} aria-describedby="adjustment-sign-hint" className="z-input" />
          <select aria-label={t("currencyLabel")} value={adjustment.currency} onChange={(e) => setAdjustment({ ...adjustment, currency: e.target.value })} className="z-input">
            <option value="EGP">EGP</option>
            <option value="USD">USD</option>
          </select>
          <div className="flex gap-2">
            <input required minLength={2} value={adjustment.reason} onChange={(e) => setAdjustment({ ...adjustment, reason: e.target.value })} placeholder={t("reasonLabel")} className="min-w-0 flex-1 z-input" />
            <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-50">{t("submitAdjustment")}</button>
          </div>
        </form>
      </section>

      <AdjustmentsLedger timeZone={timeZone} refreshKey={ledgerVersion} />

      <section className="z-card rounded-xl p-5">
        <h2 className="font-semibold text-primary">{t("disbursementsTitle")}</h2>
        <p className="mt-1 text-label-sm text-on-surface-variant">{t("amountPositiveHint")}</p>
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            const ok = await post(
              "/api/payroll/disbursements",
              {
                teacherId: disbursement.teacherId,
                amountMinor: Number(disbursement.amountMinor),
                currency: disbursement.currency,
                reason: disbursement.reason,
              },
              t("disbursementCreated"),
              true,
            );
            if (ok) setDisbursement({ ...disbursement, teacherId: "", amountMinor: "", reason: "" });
          }}
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select required aria-label={t("teacherLabel")} value={disbursement.teacherId} onChange={(e) => setDisbursement({ ...disbursement, teacherId: e.target.value })} className="z-input">
            <option value="">{t("teacherLabel")}</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>
            ))}
          </select>
          <input required type="number" min={1} value={disbursement.amountMinor} onChange={(e) => setDisbursement({ ...disbursement, amountMinor: e.target.value })} placeholder={t("colAmount")} className="z-input" />
          <select aria-label={t("currencyLabel")} value={disbursement.currency} onChange={(e) => setDisbursement({ ...disbursement, currency: e.target.value })} className="z-input">
            <option value="EGP">EGP</option>
            <option value="USD">USD</option>
          </select>
          <div className="flex gap-2">
            <input required minLength={2} value={disbursement.reason} onChange={(e) => setDisbursement({ ...disbursement, reason: e.target.value })} placeholder={t("reasonLabel")} className="min-w-0 flex-1 z-input" />
            <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-50">{t("submitDisbursement")}</button>
          </div>
        </form>
        <p className="mt-3 text-label-sm text-on-surface-variant">{t("payoutNote")}</p>
      </section>

      {message ? <p role="status" className="text-body-sm text-on-surface-variant">{message}</p> : null}
    </div>
  );
}
