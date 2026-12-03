import { openWaSessions } from "./openwa-sessions";
import { getOpenWaBaseUrl } from "./openwa-url";
import "server-only";
import { platformUrl } from "../config/platform-url";

import { toWhatsAppChatId } from "./phone";
import type {
  MessagingCredentials,
  MessagingProvider,
  MessagingRecipient,
  MessagingSendOptions,
  MessagingSendResult,
} from "./types";
import {
  composeCredentialsMessage,
  resolveMessageLanguage,
} from "./templates";
const SEND_TIMEOUT_MS = 20_000;

async function sessionNotActive(response: Response): Promise<boolean> {
  const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
  const text = Array.isArray(body?.message) ? body.message.join(" ") : typeof body?.message === "string" ? body.message : "";
  return /session\b.*\b(?:not active|not ready)/i.test(text);
}

export class OpenWAProvider implements MessagingProvider {
  private async send(
    recipient: MessagingRecipient,
    message: string,
    options?: MessagingSendOptions,
    checkReadiness = true,
  ): Promise<MessagingSendResult> {
    if (!recipient.phone) return { ok: false, error: "Recipient has no phone number." };
    const chatId = toWhatsAppChatId(recipient.phone);
    if (!chatId) return { ok: false, error: "Recipient phone number is not in a supported format." };
    const baseUrl = getOpenWaBaseUrl();
    const apiKey = process.env.OPENWA_API_KEY;
    const sessions = openWaSessions();
    if (!baseUrl || !apiKey || !sessions.length) {
      return { ok: false, error: "OpenWA is not configured." };
    }
    const headers: Record<string, string> = { "content-type": "application/json", "X-API-Key": apiKey };
    if (options?.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
    for (const session of sessions) {
      const url = `${baseUrl}/api/sessions/${encodeURIComponent(session.id)}`;
      if (checkReadiness) {
        try {
          const probe = await fetch(url, { headers: { "X-API-Key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(5000) });
          if (probe.status === 401 || probe.status === 403) {
            return { ok: false, error: "OpenWA session check unauthorized." };
          }
          if (!probe.ok) continue;
          const state = await probe.json();
          if (state?.status !== "ready" || state.engineLoaded === false) continue;
        } catch {
          continue; // No send was attempted on this session.
        }
      }
      try {
        const response = await fetch(url + "/messages/send-text", {
          method: "POST", headers, body: JSON.stringify({ chatId, text: message }),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        if ((response.status === 409 || response.status === 400) && await sessionNotActive(response)) continue;
        if (response.status === 429) return { ok: false, transient: true, error: "OpenWA rate limit." };
        if (response.ok) {
          const body = await response.json();
          const id = typeof body?.messageId === "string" ? body.messageId.trim() : "";
          if (id && id.length <= 255) return { ok: true, providerMessageId: id, providerSessionId: session.id };
        } else if (response.status < 500 && response.status !== 408) {
          return { ok: false, error: `OpenWA returned HTTP ${response.status}.` };
        }
      } catch {
        // The request may already have reached WhatsApp.
      }
      return { ok: false, uncertain: true, error: "OpenWA acceptance unconfirmed." };
    }
    return { ok: false, waitingForSession: true, transient: true, error: "No ready OpenWA session." };
  }

async sendCredentials(
  recipient: MessagingRecipient,
  credentials: MessagingCredentials,
): Promise<MessagingSendResult> {
  const language = resolveMessageLanguage(
    recipient.preferredLanguage,
  );

  const loginUrl = platformUrl(
    `/${language}/login`,
  );

  if (!loginUrl) {
    return {
      ok: false,
      error: "Platform link unavailable.",
    };
  }

  const message = composeCredentialsMessage(
    recipient,
    credentials,
    loginUrl,
  );

  return this.send(
    recipient,
    message,
    undefined,
    true,
  );
}

  sendText(recipient: MessagingRecipient, message: string, options?: MessagingSendOptions) {
    return this.send(recipient, message, options);
  }
}

export const openWaProvider: MessagingProvider = new OpenWAProvider();
