/**
 * Batch 6: POST /api/whatsapp/status — WAHA webhook. Trust comes only from
 * X-Webhook-Hmac (HMAC-SHA512 of the raw body). Ack statuses move forward only, so
 * duplicate and out-of-order events are harmless; session.status feeds the gateway state.
 */
import { createHmac } from "node:crypto";

import { POST } from "../app/api/whatsapp/status/route";
import { EMPTY_GATEWAY_STATE } from "../lib/messaging/gateway-state";
import { loadGatewayState, saveGatewayState } from "../lib/messaging/gateway-store";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/observability/logger", () => ({ logEvent: jest.fn() }));
jest.mock("../lib/messaging/readiness", () => ({ isWhatsAppDeliveryReady: async () => true }));
jest.mock("../lib/messaging/gateway-store", () => ({ loadGatewayState: jest.fn(), saveGatewayState: jest.fn() }));
jest.mock("../lib/prisma", () => ({ prisma: { notificationJob: { updateMany: jest.fn(), findFirst: jest.fn() } } }));

const KEY = "hook-secret";
const saved = { ...process.env };
const db = jest.mocked(prisma, { shallow: false });

function request(body: unknown, { key = KEY, algorithm = "sha512" }: { key?: string; algorithm?: string } = {}) {
  const raw = JSON.stringify(body);
  return new Request("https://school.example/api/whatsapp/status", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-webhook-hmac": createHmac("sha512", key).update(raw).digest("hex"),
      "x-webhook-hmac-algorithm": algorithm,
    },
    body: raw,
  });
}

const ack = (ackName: string | undefined, ackNumber?: number) => ({
  event: "message.ack",
  session: "primary",
  payload: { id: "true_201011111111@c.us_ABC", fromMe: true, ...(ackName ? { ackName } : {}), ...(ackNumber !== undefined ? { ack: ackNumber } : {}) },
});

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...saved, WAHA_WEBHOOK_HMAC_KEY: KEY, WAHA_SESSION: "primary" };
  db.notificationJob.updateMany.mockResolvedValue({ count: 1 });
  db.notificationJob.findFirst.mockResolvedValue(null);
  jest.mocked(loadGatewayState).mockResolvedValue(null);
});
afterAll(() => {
  process.env = saved;
});

test("without a configured key every webhook is refused", async () => {
  delete process.env.WAHA_WEBHOOK_HMAC_KEY;
  expect((await POST(request(ack("DEVICE")))).status).toBe(401);
});

test.each([
  ["a wrong key", { key: "other" }],
  ["another algorithm", { algorithm: "sha256" }],
])("%s is refused and nothing is stored", async (_label, options) => {
  expect((await POST(request(ack("DEVICE"), options))).status).toBe(401);
  expect(db.notificationJob.updateMany).not.toHaveBeenCalled();
});

test("an oversized body is refused", async () => {
  const response = await POST(request({ event: "message.ack", session: "primary", payload: { pad: "x".repeat(70_000) } }));
  expect(response.status).toBe(413);
});

test("events for another session are acknowledged and ignored", async () => {
  const response = await POST(request({ ...ack("DEVICE"), session: "other" }));
  expect(await response.json()).toEqual({ ok: true, ignored: true });
  expect(db.notificationJob.updateMany).not.toHaveBeenCalled();
});

test.each([
  ["SERVER", undefined, "SENT", []],
  ["DEVICE", undefined, "DELIVERED", ["SENT", "FAILED"]],
  ["READ", undefined, "READ", ["SENT", "DELIVERED", "FAILED"]],
  ["PLAYED", undefined, "READ", ["SENT", "DELIVERED", "FAILED"]],
  ["ERROR", undefined, "FAILED", ["SENT"]],
  [undefined, 2, "DELIVERED", ["SENT", "FAILED"]],
])("ack %s/%s moves the job forward to %s only", async (ackName, ackNumber, status, lower) => {
  await POST(request(ack(ackName, ackNumber)));
  const args = db.notificationJob.updateMany.mock.calls[0][0]!;
  expect(args.data).toEqual({ deliveryStatus: status, deliveryUpdatedAt: expect.any(Date) });
  expect(args.where).toEqual({
    providerMessageId: "true_201011111111@c.us_ABC",
    AND: [{ OR: [{ providerSessionId: "primary" }, { providerSessionId: null }] }],
    OR: [{ deliveryStatus: null }, { deliveryStatus: { in: lower } }],
  });
});

test("a PENDING ack is ignored", async () => {
  const response = await POST(request(ack("PENDING", 0)));
  expect(await response.json()).toEqual({ ok: true, ignored: true });
  expect(db.notificationJob.updateMany).not.toHaveBeenCalled();
});

test("an ack that arrives before the worker saved the message id asks WAHA to retry", async () => {
  db.notificationJob.updateMany.mockResolvedValue({ count: 0 });
  db.notificationJob.findFirst.mockResolvedValue({ id: "job" } as never);
  expect((await POST(request(ack("DEVICE")))).status).toBe(503);
});

test("session.status updates the gateway state", async () => {
  jest.mocked(loadGatewayState).mockResolvedValue({ ...EMPTY_GATEWAY_STATE, status: "FAILED", outageSince: "2026-12-09T09:00:00.000Z" });
  await POST(request({ event: "session.status", session: "primary", timestamp: Date.parse("2026-12-09T10:00:00Z"), payload: { status: "WORKING" } }));
  expect(saveGatewayState).toHaveBeenCalledWith(expect.objectContaining({
    status: "WORKING",
    outageSince: null,
    recoveredAt: "2026-12-09T10:00:00.000Z",
  }));
});

test("an older session.status event is ignored", async () => {
  jest.mocked(loadGatewayState).mockResolvedValue({ ...EMPTY_GATEWAY_STATE, status: "WORKING", statusAt: "2026-12-09T10:05:00.000Z" });
  await POST(request({ event: "session.status", session: "primary", timestamp: Date.parse("2026-12-09T10:00:00Z"), payload: { status: "FAILED" } }));
  expect(saveGatewayState).not.toHaveBeenCalled();
});
