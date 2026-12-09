/**
 * Batch 6: the worker's once-per-tick gateway supervision — reads the session, applies
 * the policy, performs a bounded restart, persists the state (academy_settings, no
 * migration) and never lets a persistence error stop the decision.
 */
import { superviseGateway, markGatewayRestricted } from "../lib/messaging/gateway-monitor";
import { EMPTY_GATEWAY_STATE, type GatewayState } from "../lib/messaging/gateway-state";
import type { GatewayObservation, MessagingProvider } from "../lib/messaging/types";
import { prisma } from "../lib/prisma";
import { logEvent } from "../lib/observability/logger";

jest.mock("server-only", () => ({}));
jest.mock("../lib/observability/logger", () => ({ logEvent: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    academy: { findMany: jest.fn() },
    academySetting: { findFirst: jest.fn(), upsert: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const T0 = new Date("2026-12-09T10:00:00Z");
const db = jest.mocked(prisma, { shallow: false });

function provider(observation: GatewayObservation, restartOk = true) {
  return {
    sendText: jest.fn(),
    sendCredentials: jest.fn(),
    observeSession: jest.fn(async () => observation),
    restartSession: jest.fn(async () => restartOk),
  } satisfies MessagingProvider;
}

function stored(state: GatewayState | null) {
  db.academySetting.findFirst.mockResolvedValue(state ? ({ value: state } as never) : null);
}

function savedState(): GatewayState {
  const call = db.academySetting.upsert.mock.calls.at(-1)![0];
  return call.update.value as unknown as GatewayState;
}

beforeEach(() => {
  jest.clearAllMocks();
  db.academy.findMany.mockResolvedValue([{ id: "a1" }, { id: "a2" }] as never);
  db.academySetting.upsert.mockResolvedValue({} as never);
  db.$transaction.mockImplementation(async (ops: unknown) => Promise.all(ops as Promise<unknown>[]) as never);
});

test("a provider without supervision support is always sendable (Jest fake provider)", async () => {
  const result = await superviseGateway({ sendText: jest.fn(), sendCredentials: jest.fn() }, T0);
  expect(result.sendable).toBe(true);
  expect(db.academySetting.findFirst).not.toHaveBeenCalled();
});

test("WORKING: sendable, heartbeat and state saved for every academy", async () => {
  stored(null);
  const result = await superviseGateway(provider({ kind: "status", status: "WORKING" }), T0);
  expect(result.sendable).toBe(true);
  expect(db.academySetting.upsert).toHaveBeenCalledTimes(2);
  expect(db.academySetting.upsert.mock.calls[0][0].where).toEqual({ academyId_key: { academyId: "a1", key: "whatsapp_gateway_state" } });
  expect(savedState()).toMatchObject({ status: "WORKING", workerTickAt: T0.toISOString() });
});

test("FAILED past the grace period: one restart, recorded and logged", async () => {
  stored({ ...EMPTY_GATEWAY_STATE, status: "FAILED", outageSince: new Date(T0.getTime() - 6 * 60_000).toISOString() });
  const gateway = provider({ kind: "status", status: "FAILED" });
  const result = await superviseGateway(gateway, T0);
  expect(result.sendable).toBe(false);
  expect(gateway.restartSession).toHaveBeenCalledTimes(1);
  expect(savedState().restartAttempts).toEqual([T0.toISOString()]);
  expect(jest.mocked(logEvent)).toHaveBeenCalledWith(expect.objectContaining({ event: "whatsapp.gateway.restart", service: "whatsapp" }));
});

test("QR required: no restart, manual action logged", async () => {
  stored({ ...EMPTY_GATEWAY_STATE, status: "WORKING" });
  const gateway = provider({ kind: "status", status: "SCAN_QR_CODE" });
  await superviseGateway(gateway, T0);
  expect(gateway.restartSession).not.toHaveBeenCalled();
  expect(savedState().manualActionRequired).toBe(true);
  expect(jest.mocked(logEvent)).toHaveBeenCalledWith(expect.objectContaining({ event: "whatsapp.gateway.manual_action", level: "ERROR" }));
});

test("a persistence failure is logged and the observation still decides", async () => {
  db.academySetting.findFirst.mockRejectedValue(new Error("db down"));
  const result = await superviseGateway(provider({ kind: "status", status: "WORKING" }), T0);
  expect(result.sendable).toBe(true);
  expect(jest.mocked(logEvent)).toHaveBeenCalledWith(expect.objectContaining({ event: "whatsapp.gateway.state_failed" }));
});

test("a restriction is persisted so sending stays paused across worker restarts", async () => {
  stored({ ...EMPTY_GATEWAY_STATE, status: "WORKING" });
  await markGatewayRestricted("WhatsApp account restricted; sending paused.", T0);
  expect(savedState().restricted).toEqual({ at: T0.toISOString(), reason: "WhatsApp account restricted; sending paused." });
});
