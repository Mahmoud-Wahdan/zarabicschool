"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { rangeFromInputs } from "../../../lib/schedules/form-times";

export default function TrialRequestForm({
  studentId,
  entitlementId,
  initialTimeZone = "Africa/Cairo",
}: {
  studentId: string;
  entitlementId?: string;
  initialTimeZone?: string;
}) {
  const t = useTranslations("trial");
  const [preferredStartAt, setPreferredStartAt] = useState("");
  const [timezone, setTimezone] = useState(initialTimeZone);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  if (!entitlementId) return null;
  if (submitted) return <p role="status" className="text-body-sm text-success">{t("requestSubmitted")}</p>;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const { start } = rangeFromInputs(preferredStartAt, preferredStartAt, timezone);
      const response = await fetch("/api/trials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId, preferredStartAt: start, timezone }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        setError(payload?.error?.code === "TRIAL_REQUEST_CONFLICT"
          ? t("requestAlreadyPending")
          : t("requestFailed"));
        return;
      }
      setMessage(t("requestSubmitted"));
      setSubmitted(true);
    } catch {
      setError(t("requestFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-label-md">
        {t("preferredTime")}
        <input
          type="datetime-local"
          required
          value={preferredStartAt}
          onChange={(event) => setPreferredStartAt(event.target.value)}
          className="rounded-lg border border-outline-variant bg-surface px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1 text-label-md">
        {t("timezone")}
        <input
          type="text"
          required
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          className="rounded-lg border border-outline-variant bg-surface px-3 py-2"
        />
      </label>
      <button type="submit" disabled={busy || submitted} className="btn btn-primary self-start disabled:cursor-not-allowed disabled:opacity-60">{busy ? t("submitting") : t("requestTrial")}</button>
      {message ? <p role="status" className="text-body-sm text-success">{message}</p> : null}
      {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
    </form>
  );
}
