"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";

export default function TrialRequestForm({ studentId, entitlementId }: { studentId: string; entitlementId?: string }) {
  const t = useTranslations("trial");
  const [preferredStartAt, setPreferredStartAt] = useState("");
  const [timezone, setTimezone] = useState("Africa/Cairo");
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!entitlementId) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/trials", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId, preferredStartAt: new Date(preferredStartAt).toISOString(), timezone }),
      });
      const payload = await response.json();
      setMessage(response.ok ? t("requestSubmitted") : payload.error?.message ?? t("requestFailed"));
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
      <button type="submit" disabled={busy} className="btn btn-primary self-start">{busy ? t("submitting") : t("requestTrial")}</button>
      {message ? <p role="status" className="text-body-sm text-on-surface-variant">{message}</p> : null}
    </form>
  );
}
