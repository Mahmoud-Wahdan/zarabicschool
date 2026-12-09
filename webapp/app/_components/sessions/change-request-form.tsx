"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * Batch 5 B5-22 (R54): a teacher asks staff to change a scheduled session (the existing SessionChangeRequest;
 * only Admin/Supervisor change the session itself). Reuses POST /api/sessions/[id]/change-request.
 */
export default function ChangeRequestForm({ sessionId }: { sessionId: string }) {
  const t = useTranslations("teacherRequests.change");
  const router = useRouter();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ proposedChange: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn btn-soft mt-3 text-xs">
        {t("open")}
      </button>
    );
  }
  return (
    <form
      className="mt-3 flex flex-col gap-2 rounded-lg bg-surface-container-low p-3"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        const response = await fetch(`/api/sessions/${sessionId}/change-request`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(values),
        }).catch(() => null);
        setBusy(false);
        if (response?.ok) {
          setMessage(t("sent"));
          setValues({ proposedChange: "", reason: "" });
          router.refresh();
        } else {
          setMessage(t("error"));
        }
      }}
    >
      <label htmlFor={`${ids}-change`} className="text-label-sm font-semibold text-on-surface">{t("proposed")}</label>
      <textarea id={`${ids}-change`} required minLength={2} maxLength={2000} rows={2} value={values.proposedChange} onChange={(event) => setValues({ ...values, proposedChange: event.target.value })} className="z-textarea" />
      <label htmlFor={`${ids}-reason`} className="text-label-sm font-semibold text-on-surface">{t("reason")}</label>
      <textarea id={`${ids}-reason`} required minLength={2} maxLength={1000} rows={2} value={values.reason} onChange={(event) => setValues({ ...values, reason: event.target.value })} className="z-textarea" />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className="btn btn-primary text-xs disabled:opacity-50">{t("send")}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-outline text-xs">{t("cancel")}</button>
      </div>
      <p aria-live="polite" className="text-body-sm text-on-surface-variant">{message}</p>
    </form>
  );
}
