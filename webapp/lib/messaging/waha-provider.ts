import "server-only";

import { platformUrl } from "../config/platform-url";
import { DELIVERY_UNCONFIRMED, GATEWAY_NOT_CONFIGURED } from "./errors";
import { toWhatsAppChatId } from "./phone";
import { composeCredentialsMessage, resolveMessageLanguage } from "./templates";
import type {
  GatewayObservation,
  MessagingCredentials,
  MessagingProvider,
  MessagingRecipient,
  MessagingSendResult,
} from "./types";
import { getWahaConfig, type WahaConfig } from "./waha-config";

/**
 * WAHA (GOWS engine) adapter, Batch 6. One session (WAHA_SESSION, "primary"); no backup.
 * API: GET /api/sessions/{session}, POST /api/sendText, POST /api/sessions/{session}/restart,
 * all with X-Api-Key. The key never leaves the server and is never logged.
 *
 * Nothing sent (not configured, session not WORKING, gateway unreachable) → the job waits.
 * Anything after the send request left that is not a clean answer (timeout, 5xx, 2xx
 * without an id) → "unconfirmed": the message may be on its way, so it is never re-sent.
 */
const PROBE_TIMEOUT_MS = 5_000;
const SEND_TIMEOUT_MS = 20_000;
const RESTRICTION = /\b(?:banned|ban|restricted|restriction|suspended|blocked for spam)\b/i;

function headers(config: WahaConfig): Record<string, string> {
  return { "content-type": "application/json", accept: "application/json", "X-Api-Key": config.apiKey };
}

function sessionUrl(config: WahaConfig) {
  return `${config.baseUrl}/api/sessions/${encodeURIComponent(config.session)}`;
}

function messageId(body: unknown): string {
  const id = (body as { id?: unknown } | null)?.id;
  const value = typeof id === "string" ? id : typeof (id as { _serialized?: unknown } | null)?._serialized === "string"
    ? (id as { _serialized: string })._serialized
    : "";
  const trimmed = value.trim();
  return trimmed.length <= 255 ? trimmed : "";
}

async function errorText(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { message?: unknown; error?: unknown } | null;
  const parts = [body?.message, body?.error].flat().filter((part): part is string => typeof part === "string");
  return parts.join(" ").slice(0, 300);
}

async function observe(config: WahaConfig): Promise<GatewayObservation> {
  try {
    const response = await fetch(sessionUrl(config), {
      headers: headers(config),
      cache: "no-store",
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
    if (response.status === 401 || response.status === 403) return { kind: "unauthorized" };
    if (response.status === 404) return { kind: "missing" };
    if (!response.ok) return { kind: "unreachable" };
    const body = (await response.json().catch(() => null)) as { status?: unknown } | null;
    return typeof body?.status === "string" ? { kind: "status", status: body.status } : { kind: "unreachable" };
  } catch {
    return { kind: "unreachable" };
  }
}

export class WahaProvider implements MessagingProvider {
  private async send(recipient: MessagingRecipient, message: string): Promise<MessagingSendResult> {
    if (!recipient.phone) return { ok: false, error: "Recipient has no phone number." };
    const chatId = toWhatsAppChatId(recipient.phone);
    if (!chatId) return { ok: false, error: "Recipient phone number is not in a supported format." };
    const config = getWahaConfig();
    if (!config) return { ok: false, waitingForSession: true, transient: true, error: GATEWAY_NOT_CONFIGURED };

    const state = await observe(config);
    if (state.kind === "unauthorized") return { ok: false, error: "WhatsApp gateway rejected the API key." };
    if (state.kind !== "status" || state.status !== "WORKING") {
      return { ok: false, waitingForSession: true, transient: true, error: "WhatsApp session is not ready." };
    }

    let response: Response;
    try {
      response = await fetch(`${config.baseUrl}/api/sendText`, {
        method: "POST",
        headers: headers(config),
        body: JSON.stringify({ session: config.session, chatId, text: message }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
    } catch {
      return { ok: false, uncertain: true, error: DELIVERY_UNCONFIRMED };
    }
    if (response.ok) {
      const id = messageId(await response.json().catch(() => null));
      return id
        ? { ok: true, providerMessageId: id, providerSessionId: config.session }
        : { ok: false, uncertain: true, error: DELIVERY_UNCONFIRMED };
    }
    if (response.status === 429) return { ok: false, transient: true, error: "WhatsApp gateway rate limit." };
    if (response.status >= 500 || response.status === 408) return { ok: false, uncertain: true, error: DELIVERY_UNCONFIRMED };
    if (RESTRICTION.test(await errorText(response))) {
      return { ok: false, restricted: true, error: "WhatsApp account restricted; sending paused." };
    }
    return { ok: false, error: `WhatsApp gateway returned HTTP ${response.status}.` };
  }

  async sendCredentials(recipient: MessagingRecipient, credentials: MessagingCredentials): Promise<MessagingSendResult> {
    const language = resolveMessageLanguage(recipient.preferredLanguage);
    const loginUrl = platformUrl(`/${language}/login`);
    if (!loginUrl) return { ok: false, error: "Platform link unavailable." };
    return this.send(recipient, composeCredentialsMessage(recipient, credentials, loginUrl));
  }

  // MessagingSendOptions.idempotencyKey is not forwarded: WAHA has no idempotency header,
  // so the queue (unique dedup key, atomic claim, no re-send when unconfirmed) prevents duplicates.
  sendText(recipient: MessagingRecipient, message: string) {
    return this.send(recipient, message);
  }

  async observeSession(): Promise<GatewayObservation> {
    const config = getWahaConfig();
    return config ? observe(config) : { kind: "not_configured" };
  }

  async restartSession(): Promise<boolean> {
    const config = getWahaConfig();
    if (!config) return false;
    try {
      const response = await fetch(`${sessionUrl(config)}/restart`, {
        method: "POST",
        headers: headers(config),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

export const wahaProvider: MessagingProvider = new WahaProvider();
