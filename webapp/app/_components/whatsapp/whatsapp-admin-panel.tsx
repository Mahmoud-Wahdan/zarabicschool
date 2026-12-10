"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useStepUp } from "../auth/step-up";
import { RESTARTS_PER_HOUR, type GatewayState } from "../../../lib/messaging/gateway-state";
import { formatDateTime } from "../../../lib/schedules/display";

type Gateway = { reachable: boolean; httpStatus: number | null; version: string | null; engine: string | null; tier: string | null } | null;
type Health = { configured: boolean; gateway: Gateway; session: { status: string | null } | null; state: GatewayState | null };
type Recipient = { id: string; displayName: string; username: string; role: string };

const STATUS_WORDS = new Set(["WORKING", "STARTING", "FAILED", "STOPPED", "SCAN_QR_CODE", "PASSKEY_REQUIRED", "PASSKEY_CONFIRMATION_REQUIRED", "UNREACHABLE", "MISSING", "UNAUTHORIZED", "NOT_CONFIGURED"]);
const WORKER_STALE_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

const ERROR_KEYS: Record<string, string> = {
  RATE_LIMITED: "errorRateLimited",
  RECIPIENT_NO_PHONE: "errorNoPhone",
  VALIDATION_ERROR: "errorValidation",
  WHATSAPP_MIGRATION_PENDING: "migrationPending",
};

export default function WhatsAppAdminPanel({
  ready,
  initialContactNumber,
  recipients,
  initialState,
  now: initialNow,
  timeZone,
  locale,
}: {
  ready: boolean;
  initialContactNumber: string;
  recipients: Recipient[];
  initialState: GatewayState | null;
  /** Server render time (ISO), so the first render needs no client clock. */
  now: string;
  timeZone: string;
  locale: string;
}) {
  const { dialog: stepUpDialog, fetchWithStepUp } = useStepUp();
  const t = useTranslations("whatsappAdmin");
  const [health, setHealth] = useState<Health | null>(null);
  const [gatewayState, setGatewayState] = useState<GatewayState | null>(initialState);
  const [checkedAt, setCheckedAt] = useState(initialNow);
  const [resumeNote, setResumeNote] = useState<string | null>(null);
  const [resuming, setResuming] = useState(false);
  const [checking, setChecking] = useState(false);
  const [contact, setContact] = useState(initialContactNumber);
  const [contactNote, setContactNote] = useState<string | null>(null);
  const [recipientId, setRecipientId] = useState("");
  const [body, setBody] = useState("");
  const [messageNote, setMessageNote] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function errorText(response: Response) {
    const payload = (await response.json().catch(() => null)) as { error?: { code?: string } } | null;
    const key = payload?.error?.code ? ERROR_KEYS[payload.error.code] : undefined;
    return t(key ?? "error");
  }

  async function checkHealth() {
    setChecking(true);
    try {
      const response = await fetch("/api/admin/whatsapp/health", { cache: "no-store" });
      const data = response.ok ? ((await response.json()) as { data: Health }).data : null;
      setHealth(data);
      if (data?.state) setGatewayState(data.state);
      setCheckedAt(new Date().toISOString());
    } catch {
      setHealth(null);
    } finally {
      setChecking(false);
    }
  }

  async function saveContact(event: React.FormEvent) {
    event.preventDefault();
    setContactNote(null);
    try {
      const response = await fetchWithStepUp("/api/admin/settings/whatsapp-number", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ number: contact }),
      });
      setContactNote(response.ok ? t("contactSaved") : await errorText(response));
    } catch {
      setContactNote(t("error"));
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    setMessageNote(null);
    setSending(true);
    try {
      const response = await fetch("/api/admin/messages", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipientUserId: recipientId, body }),
      });
      if (response.ok) {
        setBody("");
        setMessageNote(t("messageQueued"));
      } else {
        setMessageNote(await errorText(response));
      }
    } catch {
      setMessageNote(t("error"));
    } finally {
      setSending(false);
    }
  }

  async function resumeSending() {
    setResuming(true);
    setResumeNote(null);
    try {
      const response = await fetch("/api/admin/whatsapp/gateway", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "resume" }),
      });
      if (response.ok) {
        setGatewayState((state) => (state ? { ...state, restricted: null } : state));
        setResumeNote(t("resumed"));
      } else {
        setResumeNote(await errorText(response));
      }
    } catch {
      setResumeNote(t("error"));
    } finally {
      setResuming(false);
    }
  }

  const when = (iso: string | null) => (iso ? formatDateTime(iso, timeZone, locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB") : t("never"));
  const statusWord = (status: string | null | undefined) =>
    status ? (STATUS_WORDS.has(status) ? t(`statusWords.${status}`) : status) : "—";
  const nowMs = Date.parse(checkedAt);
  const restartsLastHour = gatewayState?.restartAttempts.filter((iso) => nowMs - Date.parse(iso) < HOUR_MS).length ?? 0;
  const workerStale = gatewayState !== null && (!gatewayState.workerTickAt || nowMs - Date.parse(gatewayState.workerTickAt) >= WORKER_STALE_MS);
  const sessionStatus = health?.session?.status ?? gatewayState?.status ?? null;

  function row(label: string, value: string) {
    return (
      <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
        <dt className="text-on-surface-variant">{label}</dt>
        <dd className="text-end font-semibold text-on-surface tabular-nums">{value}</dd>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="z-card space-y-3 rounded-xl p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-title-md font-bold text-primary">{t("healthTitle")}</h2>
          <button type="button" className="btn btn-soft" onClick={checkHealth} disabled={checking}>
            {t("healthCheck")}
          </button>
        </div>
        {health && !health.configured ? (
          <p role="alert" className="text-body-sm text-error">{t("healthNotConfigured")}</p>
        ) : null}
        {gatewayState?.restricted ? (
          <div role="alert" className="space-y-2 rounded-lg border border-error bg-error-container p-3 text-on-error-container">
            <p className="font-semibold">{t("restrictedTitle")}</p>
            <p className="text-body-sm">{t("restrictedHint", { at: when(gatewayState.restricted.at) })}</p>
            <button type="button" className="btn btn-primary" onClick={resumeSending} disabled={resuming}>
              {t("resume")}
            </button>
          </div>
        ) : null}
        {resumeNote ? <p role="status" className="text-body-sm text-on-surface-variant">{resumeNote}</p> : null}
        {gatewayState?.manualActionRequired ? <p role="alert" className="text-body-sm font-semibold text-error">{t("manualAction")}</p> : null}
        {workerStale ? <p role="status" className="text-body-sm text-error">{t("workerStale")}</p> : null}
        {sessionStatus && sessionStatus !== "WORKING" && !gatewayState?.manualActionRequired ? (
          <p role="status" className="text-body-sm text-on-surface-variant">{t("sessionsOffline")}</p>
        ) : null}
        {gatewayState || health?.configured ? (
          <dl className="divide-y divide-outline-variant text-body-sm">
            {row(t("primarySession"), statusWord(sessionStatus))}
            {health?.configured
              ? row(t("gatewayLabel"), health.gateway?.reachable
                ? [health.gateway.version, health.gateway.engine, health.gateway.tier].filter(Boolean).join(" · ") || `HTTP ${health.gateway.httpStatus}`
                : t("healthUnreachable"))
              : null}
            {gatewayState ? row(t("lastWorking"), when(gatewayState.lastWorkingAt)) : null}
            {gatewayState?.outageSince
              ? row(t("outageSince"), when(gatewayState.outageSince))
              : gatewayState ? row(t("recoveredAt"), when(gatewayState.recoveredAt)) : null}
            {gatewayState ? row(t("restarts"), t("restartsValue", { count: restartsLastHour, max: RESTARTS_PER_HOUR })) : null}
            {gatewayState ? row(t("workerCheck"), when(gatewayState.workerTickAt)) : null}
          </dl>
        ) : (
          <p className="text-body-sm text-on-surface-variant">{t("stateUnknown")}</p>
        )}
      </section>

      <form className="z-card space-y-3 rounded-xl p-4" onSubmit={saveContact}>
        <h2 className="text-title-md font-bold text-primary">{t("contactTitle")}</h2>
        <p className="text-body-sm text-on-surface-variant">{t("contactHint")}</p>
        <input
          className="z-input w-full"
          dir="ltr"
          inputMode="tel"
          aria-label={t("contactTitle")}
          value={contact}
          onChange={(event) => setContact(event.target.value)}
          maxLength={32}
          required
        />
        <button type="submit" className="btn btn-soft">
          {t("contactSave")}
        </button>
        {contactNote ? (
          <p role="status" className="text-body-sm text-on-surface-variant">
            {contactNote}
          </p>
        ) : null}
      </form>

      <form className="z-card space-y-3 rounded-xl p-4 lg:col-span-2" onSubmit={sendMessage}>
        <h2 className="text-title-md font-bold text-primary">{t("messageTitle")}</h2>
        <p className="text-body-sm text-on-surface-variant">{ready ? t("messageHint") : t("migrationPending")}</p>
        <label className="flex flex-col gap-1 text-label-sm text-on-surface-variant">
          {t("messageRecipient")}
          <select
            className="z-input"
            value={recipientId}
            onChange={(event) => setRecipientId(event.target.value)}
            required
            disabled={!ready}
          >
            <option value="">{t("messageRecipientPick")}</option>
            {recipients.map((recipient) => (
              <option key={recipient.id} value={recipient.id}>
                {recipient.displayName} · {recipient.username} · {recipient.role}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label-sm text-on-surface-variant">
          {t("messageBody")}
          <textarea
            className="z-input min-h-32"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={4000}
            required
            disabled={!ready}
          />
        </label>
        <button type="submit" className="btn btn-primary" disabled={!ready || sending}>
          {t("messageSend")}
        </button>
        {messageNote ? (
          <p role="status" className="text-body-sm text-on-surface-variant">
            {messageNote}
          </p>
        ) : null}
      </form>
      {stepUpDialog}
    </div>
  );
}
