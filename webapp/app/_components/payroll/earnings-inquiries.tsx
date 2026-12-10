"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * Batch 5 B5-23 (owner Q15) earnings inquiries. The teacher asks about one earnings entry and can reply; the
 * Admin responds and closes. Data arrives already scoped from the server (teacher: own; Admin: academy).
 * No action here changes earnings.
 */
export type InquiryView = {
  id: string;
  status: "OPEN" | "ANSWERED" | "CLOSED";
  entryLabel: string;
  teacherName?: string;
  events: { id: string; eventType: string; actorRole: string; message: string | null; at: string }[];
};

async function send(url: string, body: unknown) {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const payload = response ? await response.json().catch(() => null) : null;
  return { ok: Boolean(response?.ok), code: payload?.error?.code as string | undefined };
}

/** "Ask about this entry" for one earnings row (teacher). */
export function OpenInquiryButton({ payrollLedgerId }: { payrollLedgerId: string }) {
  const t = useTranslations("earningsInquiries");
  const router = useRouter();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 w-fit items-center text-label-md font-semibold text-primary underline-offset-2 hover:underline">{t("ask")}</button>;
  return (
    <form
      className="flex min-w-64 flex-col gap-2"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const result = await send("/api/payroll/inquiries", { payrollLedgerId, message });
        setBusy(false);
        setStatus(result.ok ? t("sent") : result.code === "ALREADY_OPEN" ? t("alreadyOpen") : t("error"));
        if (result.ok) {
          setOpen(false);
          router.refresh();
        }
      }}
    >
      <label htmlFor={`${ids}-message`} className="sr-only">{t("question")}</label>
      <textarea id={`${ids}-message`} required minLength={2} maxLength={2000} rows={2} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={t("question")} className="z-input" />
      <div className="flex gap-2">
        <button disabled={busy} className="btn btn-primary text-xs disabled:opacity-50">{t("send")}</button>
        <button type="button" onClick={() => setOpen(false)} className="btn btn-outline text-xs">{t("cancel")}</button>
      </div>
      <p aria-live="polite" className="text-label-sm text-on-surface-variant">{status}</p>
    </form>
  );
}

function InquiryActions({ inquiry, viewer }: { inquiry: InquiryView; viewer: "TEACHER" | "ADMIN" }) {
  const t = useTranslations("earningsInquiries");
  const router = useRouter();
  const ids = useId();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  if (inquiry.status === "CLOSED") return null;
  async function act(action: "REPLY" | "RESPOND" | "CLOSE") {
    setBusy(true);
    const result = await send(`/api/payroll/inquiries/${inquiry.id}`, { action, message: message || undefined });
    setBusy(false);
    setStatus(result.ok ? t("saved") : t("error"));
    if (result.ok) {
      setMessage("");
      router.refresh();
    }
  }
  return (
    <div className="mt-2 flex flex-col gap-2">
      <label htmlFor={`${ids}-reply`} className="sr-only">{t("message")}</label>
      <textarea id={`${ids}-reply`} maxLength={2000} rows={2} value={message} onChange={(event) => setMessage(event.target.value)} placeholder={t("message")} className="z-input" />
      <div className="flex flex-wrap gap-2">
        {viewer === "TEACHER" ? (
          <button type="button" disabled={busy || message.trim().length < 2} onClick={() => void act("REPLY")} className="btn btn-primary text-xs disabled:opacity-50">{t("reply")}</button>
        ) : (
          <>
            <button type="button" disabled={busy || message.trim().length < 2} onClick={() => void act("RESPOND")} className="btn btn-primary text-xs disabled:opacity-50">{t("respond")}</button>
            <button type="button" disabled={busy} onClick={() => void act("CLOSE")} className="btn btn-outline text-xs">{t("close")}</button>
          </>
        )}
      </div>
      <p aria-live="polite" className="text-label-sm text-on-surface-variant">{status}</p>
    </div>
  );
}

/** The inquiry threads for the teacher (own) or the Admin (academy). */
export function InquiryList({ inquiries, viewer }: { inquiries: InquiryView[]; viewer: "TEACHER" | "ADMIN" }) {
  const t = useTranslations("earningsInquiries");
  return (
    <section id="inquiries" className="z-card rounded-xl p-5" aria-labelledby="inquiries-title">
      <h2 id="inquiries-title" className="font-semibold text-primary">{t("title")}</h2>
      {inquiries.length === 0 ? (
        <p className="mt-2 text-body-sm text-on-surface-variant">{t("empty")}</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {inquiries.map((inquiry) => (
            <li key={inquiry.id} className="rounded-lg border border-outline-variant p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-body-md font-semibold text-on-surface">
                  {inquiry.teacherName ? `${inquiry.teacherName} · ` : ""}{inquiry.entryLabel}
                </span>
                <span className={`badge ${inquiry.status === "CLOSED" ? "badge--neutral" : inquiry.status === "ANSWERED" ? "badge--success" : "badge--pending"}`}>{t(`statuses.${inquiry.status}`)}</span>
              </div>
              <ol className="mt-2 flex flex-col gap-1.5">
                {inquiry.events.map((event) => (
                  <li key={event.id} className="text-body-sm">
                    <span className="font-semibold text-primary">{t(`events.${event.eventType}`)}</span>
                    <span className="ms-2 text-label-sm text-on-surface-variant tabular-nums">{event.at}</span>
                    {event.message ? <p className="text-on-surface" dir="auto">{event.message}</p> : null}
                  </li>
                ))}
              </ol>
              <InquiryActions inquiry={inquiry} viewer={viewer} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
