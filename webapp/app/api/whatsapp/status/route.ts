import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";

import { applySessionEvent, EMPTY_GATEWAY_STATE } from "../../../../lib/messaging/gateway-state";
import { loadGatewayState, saveGatewayState } from "../../../../lib/messaging/gateway-store";
import { isWhatsAppDeliveryReady } from "../../../../lib/messaging/readiness";
import { prisma } from "../../../../lib/prisma";
import { errorResponse } from "../../../../lib/request";
import { logEvent } from "../../../../lib/observability/logger";

/**
 * POST /api/whatsapp/status — WAHA webhook (Batch 6; global WHATSAPP_HOOK_* config).
 *
 * No session auth: the caller is WAHA. Trust comes ONLY from `X-Webhook-Hmac`, the hex
 * HMAC-SHA512 of the exact raw body keyed with WAHA_WEBHOOK_HMAC_KEY (the same value as
 * WAHA's WHATSAPP_HOOK_HMAC_KEY), read with req.text() before any JSON parsing and
 * compared timing-safe; `X-Webhook-Hmac-Algorithm`, when present, must be sha512.
 * Missing key, missing or wrong signature = 401 and nothing is stored.
 *
 * Subscribed events: message.ack and session.status (any other event is acknowledged
 * and ignored). Ids and statuses only are stored — never message content. Delivery
 * status only moves forward (SENT → DELIVERED → READ; FAILED never overwrites
 * DELIVERED/READ), so duplicate and out-of-order acks are no-ops; an older
 * session.status than the stored one is ignored.
 */
const MAX_BODY_BYTES = 64 * 1024;
const RANK: Record<string, number> = { SENT: 1, DELIVERED: 2, READ: 3 };
type DeliveryStatus = "SENT" | "DELIVERED" | "READ" | "FAILED";
const ACK_BY_NAME: Record<string, DeliveryStatus | undefined> = {
  ERROR: "FAILED",
  SERVER: "SENT",
  DEVICE: "DELIVERED",
  READ: "READ",
  PLAYED: "READ",
};
const ACK_BY_NUMBER: Record<number, DeliveryStatus | undefined> = { [-1]: "FAILED", 1: "SENT", 2: "DELIVERED", 3: "READ", 4: "READ" };

function signatureValid(rawBody: string, header: string | null, secret: string): boolean {
  if (!header || !/^[0-9a-f]+$/i.test(header)) return false;
  const received = Buffer.from(header, "hex");
  const expected = createHmac("sha512", secret).update(rawBody, "utf8").digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function deliveryStatus(payload: Record<string, unknown> | undefined): DeliveryStatus | null {
  if (typeof payload?.ackName === "string") return ACK_BY_NAME[payload.ackName.toUpperCase()] ?? null;
  return typeof payload?.ack === "number" ? ACK_BY_NUMBER[payload.ack] ?? null : null;
}

/** The event time: the envelope timestamp, else the newest of payload.statuses, else now. */
function eventTime(envelope: { timestamp?: unknown; payload?: Record<string, unknown> }): Date {
  if (typeof envelope.timestamp === "number") return new Date(envelope.timestamp);
  const statuses = Array.isArray(envelope.payload?.statuses) ? envelope.payload.statuses : [];
  const times = statuses.map((entry) => (entry as { timestamp?: unknown })?.timestamp).filter((value): value is number => typeof value === "number");
  return times.length ? new Date(Math.max(...times)) : new Date();
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  const requestStartedAt = Date.now();
  const secret = process.env.WAHA_WEBHOOK_HMAC_KEY;
  const sessionName = process.env.WAHA_SESSION?.trim();
  if (!secret || !sessionName) return errorResponse(401, "UNAUTHORIZED", "Webhook signature required.");

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_BODY_BYTES) return errorResponse(413, "PAYLOAD_TOO_LARGE", "Payload too large.");
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_BODY_BYTES) {
    return errorResponse(413, "PAYLOAD_TOO_LARGE", "Payload too large.");
  }
  const algorithm = request.headers.get("x-webhook-hmac-algorithm");
  if ((algorithm && algorithm.toLowerCase() !== "sha512") || !signatureValid(rawBody, request.headers.get("x-webhook-hmac"), secret)) {
    return errorResponse(401, "UNAUTHORIZED", "Invalid webhook signature.");
  }

  let envelope: { event?: unknown; session?: unknown; timestamp?: unknown; payload?: Record<string, unknown> } | null = null;
  try {
    envelope = JSON.parse(rawBody);
  } catch {
    return errorResponse(400, "VALIDATION_ERROR", "Body is not valid JSON.");
  }
  if (!envelope || envelope.session !== sessionName) {
    // Signed but for another WAHA session — acknowledge, store nothing.
    return NextResponse.json({ ok: true, ignored: true });
  }
  const event = typeof envelope.event === "string" ? envelope.event : "";

  if (event === "session.status") {
    const status = typeof envelope.payload?.status === "string" ? envelope.payload.status.slice(0, 40) : null;
    if (!status) return NextResponse.json({ ok: true, ignored: true });
    const next = applySessionEvent((await loadGatewayState()) ?? EMPTY_GATEWAY_STATE, status, eventTime(envelope));
    if (next) await saveGatewayState(next);
    logEvent({
      level: status === "WORKING" ? "INFO" : "WARN",
      event: "webhook.waha.session_status",
      requestId,
      route: "/api/whatsapp/status",
      method: "POST",
      status: 200,
      durationMs: Date.now() - requestStartedAt,
      service: "whatsapp",
      errorCode: status,
    });
    return NextResponse.json({ ok: true });
  }

  if (event !== "message.ack") return NextResponse.json({ ok: true, ignored: true });

  const messageId = typeof envelope.payload?.id === "string" ? envelope.payload.id.slice(0, 255) : null;
  const status = deliveryStatus(envelope.payload);
  if (!messageId || !status) return NextResponse.json({ ok: true, ignored: true });

  // Pre-migration the columns do not exist yet: acknowledge so WAHA does not
  // keep retrying, store nothing (self-heals once the owner applies it).
  if (!(await isWhatsAppDeliveryReady())) return NextResponse.json({ ok: true, ignored: true });

  // Forward-only, conditional update (concurrent/replayed deliveries are no-ops).
  const lowerStatuses =
    status === "FAILED"
      ? ["SENT"]
      : Object.keys(RANK).filter((key) => RANK[key] < RANK[status]).concat(status === "SENT" ? [] : ["FAILED"]);
  const applied = await prisma.notificationJob.updateMany({
    where: {
      providerMessageId: messageId,
      AND: [{ OR: [{ providerSessionId: sessionName }, { providerSessionId: null }] }],
      OR: [{ deliveryStatus: null }, { deliveryStatus: { in: lowerStatuses } }],
    },
    data: { deliveryStatus: status, deliveryUpdatedAt: new Date() },
  });
  // WAHA can acknowledge delivery while the worker is still saving the send response.
  if (applied.count === 0 && await prisma.notificationJob.findFirst({
    where: { status: "PROCESSING", providerMessageId: null }, select: { id: true },
  })) {
    return NextResponse.json({ retry: true }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
