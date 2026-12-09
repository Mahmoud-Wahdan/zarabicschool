import { GATEWAY_NOT_CONFIGURED } from "../../lib/messaging/errors";
import type { MessagingProvider, MessagingSendResult } from "../../lib/messaging/types";

/**
 * Test-only MessagingProvider (Phase 8, owner 2026-10-26: tests never call the WhatsApp gateway).
 * Installed for EVERY suite by `fake-messaging.setup.ts` (jest setupFilesAfterEnv),
 * which replaces `getMessagingProvider()`.
 *
 * It mirrors the WAHA adapter's documented contract without any network:
 *  - no phone → permanent failure, like the adapter;
 *  - WAHA_URL / WAHA_API_KEY / WAHA_SESSION missing → the adapter's
 *    "waiting" result (the job is held, not failed);
 *  - otherwise the send is recorded (ids and lengths only) and succeeds.
 * `failNext()` forces the next send to fail with a chosen error.
 */
type SentRecord = { kind: "text" | "credentials"; userId: string; messageLength: number };

let sent: SentRecord[] = [];
let forcedFailure: MessagingSendResult | null = null;
let counter = 0;

export const fakeMessaging = {
  get sent(): readonly SentRecord[] {
    return sent;
  },
  failNext(error = "Fake provider failure.", transient = false) {
    forcedFailure = { ok: false, error, transient };
  },
  reset() {
    sent = [];
    forcedFailure = null;
  },
};

function configured() {
  return Boolean(process.env.WAHA_URL && process.env.WAHA_API_KEY && process.env.WAHA_SESSION);
}

function send(kind: SentRecord["kind"], userId: string, phone: string | null, messageLength: number): MessagingSendResult {
  if (forcedFailure) {
    const failure = forcedFailure;
    forcedFailure = null;
    return failure;
  }
  if (!phone) return { ok: false, error: "Recipient has no phone number." };
  if (!configured()) return { ok: false, waitingForSession: true, transient: true, error: GATEWAY_NOT_CONFIGURED };
  counter += 1;
  sent.push({ kind, userId, messageLength });
  return { ok: true, providerMessageId: `fake-${counter}` };
}

export const fakeMessagingProvider: MessagingProvider = {
  async sendText(recipient, message) {
    return send("text", recipient.userId, recipient.phone, message.length);
  },
  async sendCredentials(recipient, credentials) {
    return send("credentials", recipient.userId, recipient.phone, credentials.username.length);
  },
};
