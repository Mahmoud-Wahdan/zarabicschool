"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * Batch 5 B5-15 (owner Q11): the Supervisor's recommendation on a Teacher application. It informs the Admin's
 * hiring decision and never hires, rejects or sets compensation.
 */
export default function RecommendationForm({ applicationId, current }: { applicationId: string; current: "HIRE" | "DO_NOT_HIRE" | null }) {
  const t = useTranslations("adminApplications.recommendation");
  const router = useRouter();
  const ids = useId();
  const [value, setValue] = useState<"HIRE" | "DO_NOT_HIRE">(current ?? "HIRE");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  return (
    <form
      className="mt-4 z-card flex flex-col gap-3 rounded-xl p-5"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        const response = await fetch(`/api/applications/${applicationId}/recommend`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ recommendation: value, note }),
        }).catch(() => null);
        setBusy(false);
        if (response?.ok) {
          setMessage(t("saved"));
          router.refresh();
        } else {
          setMessage(t("error"));
        }
      }}
    >
      <h2 className="font-semibold text-primary">{t("title")}</h2>
      <p className="text-body-sm text-on-surface-variant">{t("hint")}</p>
      <fieldset className="flex flex-wrap gap-4">
        <legend className="sr-only">{t("title")}</legend>
        {(["HIRE", "DO_NOT_HIRE"] as const).map((option) => (
          <label key={option} className="flex items-center gap-2 text-body-sm">
            <input type="radio" name={`${ids}-recommendation`} checked={value === option} onChange={() => setValue(option)} />
            {t(`options.${option}`)}
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
        {t("note")}
        <textarea required minLength={5} maxLength={2000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} className="z-input" />
      </label>
      <button disabled={busy} className="btn btn-primary self-start disabled:opacity-50">{t("save")}</button>
      <p aria-live="polite" className="text-body-sm text-on-surface-variant">{message}</p>
    </form>
  );
}
