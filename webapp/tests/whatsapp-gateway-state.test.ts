/**
 * Batch 6 D5: gateway supervision policy (pure). Native reconnection first; at most 3
 * restarts per rolling hour, 5 minutes apart; never restart a STOPPED session or one
 * waiting for QR/passkey; manual action is surfaced to the Admin.
 */
import {
  applyObservation,
  applySessionEvent,
  EMPTY_GATEWAY_STATE,
  gatewayAlert,
  recordRestart,
  type GatewayState,
} from "../lib/messaging/gateway-state";

const T0 = new Date("2026-12-09T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
const status = (value: string) => ({ kind: "status" as const, status: value });

function down(since: Date, extra: Partial<GatewayState> = {}): GatewayState {
  return { ...EMPTY_GATEWAY_STATE, status: "FAILED", outageSince: since.toISOString(), ...extra };
}

test("WORKING is sendable and closes an outage", () => {
  const result = applyObservation(down(T0), status("WORKING"), at(3));
  expect(result.sendable).toBe(true);
  expect(result.restart).toBe(false);
  expect(result.state).toMatchObject({
    status: "WORKING",
    outageSince: null,
    recoveredAt: at(3).toISOString(),
    lastWorkingAt: at(3).toISOString(),
    manualActionRequired: false,
    reason: null,
  });
  expect(result.events).toContain("recovered");
});

test("a restriction keeps sending paused even while WORKING", () => {
  const restricted = { ...EMPTY_GATEWAY_STATE, restricted: { at: T0.toISOString(), reason: "banned" } };
  expect(applyObservation(restricted, status("WORKING"), at(1)).sendable).toBe(false);
});

test("the first non-WORKING observation opens an outage without restarting", () => {
  const result = applyObservation({ ...EMPTY_GATEWAY_STATE, status: "WORKING" }, status("FAILED"), T0);
  expect(result.sendable).toBe(false);
  expect(result.restart).toBe(false);
  expect(result.state.outageSince).toBe(T0.toISOString());
  expect(result.events).toContain("down");
});

test("FAILED is given 5 minutes of native reconnection, then restarted", () => {
  expect(applyObservation(down(T0), status("FAILED"), at(4)).restart).toBe(false);
  expect(applyObservation(down(T0), status("FAILED"), at(5)).restart).toBe(true);
});

test("STARTING is left alone for 15 minutes", () => {
  expect(applyObservation(down(T0), status("STARTING"), at(14)).restart).toBe(false);
  expect(applyObservation(down(T0), status("STARTING"), at(15)).restart).toBe(true);
});

test("restarts keep a 5-minute cooldown", () => {
  const state = recordRestart(down(T0), at(5));
  expect(applyObservation(state, status("FAILED"), at(9)).restart).toBe(false);
  expect(applyObservation(state, status("FAILED"), at(10)).restart).toBe(true);
});

test("at most 3 restarts per rolling hour, then manual action", () => {
  let state = down(T0);
  for (const minute of [5, 10, 15]) state = recordRestart(state, at(minute));
  const blocked = applyObservation(state, status("FAILED"), at(30));
  expect(blocked.restart).toBe(false);
  expect(blocked.state.manualActionRequired).toBe(true);
  expect(blocked.events).toContain("manual_action");
  // An hour after the first attempt, one slot frees up again.
  expect(applyObservation(state, status("FAILED"), at(66)).restart).toBe(true);
});

test("old restart attempts are pruned", () => {
  const state = recordRestart(recordRestart(down(T0), at(0)), at(70));
  expect(state.restartAttempts).toEqual([at(70).toISOString()]);
});

test.each([
  [status("STOPPED")],
  [status("SCAN_QR_CODE")],
  [status("PASSKEY_REQUIRED")],
  [status("PASSKEY_CONFIRMATION_REQUIRED")],
  [{ kind: "missing" as const }],
  [{ kind: "unauthorized" as const }],
  [{ kind: "not_configured" as const }],
])("%o is never restarted and needs manual action", (observation) => {
  const result = applyObservation(down(at(-120)), observation, T0);
  expect(result.restart).toBe(false);
  expect(result.sendable).toBe(false);
  expect(result.state.manualActionRequired).toBe(true);
  expect(result.state.reason).toEqual(expect.any(String));
});

test("an unreachable gateway is held, and needs manual action after 15 minutes", () => {
  expect(applyObservation(down(T0), { kind: "unreachable" }, at(10)).state.manualActionRequired).toBe(false);
  const late = applyObservation(down(T0), { kind: "unreachable" }, at(15));
  expect(late.state.manualActionRequired).toBe(true);
  expect(late.restart).toBe(false);
});

describe("session.status webhook events", () => {
  test("apply when newer than the stored observation", () => {
    const next = applySessionEvent(down(T0, { statusAt: T0.toISOString() }), "WORKING", at(1));
    expect(next).toMatchObject({ status: "WORKING", outageSince: null, recoveredAt: at(1).toISOString() });
  });

  test("are ignored when older (out of order)", () => {
    const state = { ...EMPTY_GATEWAY_STATE, status: "WORKING", statusAt: at(5).toISOString() };
    expect(applySessionEvent(state, "FAILED", at(4))).toBeNull();
  });
});

describe("Admin alert", () => {
  test("none while healthy with a fresh worker heartbeat", () => {
    const healthy = { ...EMPTY_GATEWAY_STATE, status: "WORKING", workerTickAt: T0.toISOString() };
    expect(gatewayAlert(healthy, at(2))).toBeNull();
  });

  test("lists every reason that needs attention", () => {
    const state = down(T0, {
      manualActionRequired: true,
      restricted: { at: T0.toISOString(), reason: "banned" },
      workerTickAt: T0.toISOString(),
    });
    expect(gatewayAlert(state, at(6))?.reasons).toEqual(["DOWN", "MANUAL", "RESTRICTED", "WORKER_STALE"]);
  });

  test("nothing is reported before any state exists", () => {
    expect(gatewayAlert(null, T0)).toBeNull();
  });
});
