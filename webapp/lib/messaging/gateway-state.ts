import type { GatewayObservation } from "./types";

/**
 * WhatsApp gateway supervision policy (Batch 6, owner D5/D6). Pure: the worker
 * (gateway-monitor.ts) and the session.status webhook feed it observations and persist
 * the result. Native reconnection comes first; restarts are bounded (3 per rolling
 * hour, 5 minutes apart) and never touch a session that was stopped on purpose or is
 * waiting for QR/passkey authentication. Auth data is never deleted.
 */
export type GatewayState = {
  /** Last observed WAHA status, or UNREACHABLE / MISSING / UNAUTHORIZED / NOT_CONFIGURED. */
  status: string | null;
  statusAt: string | null;
  reason: string | null;
  lastWorkingAt: string | null;
  outageSince: string | null;
  recoveredAt: string | null;
  restartAttempts: string[];
  manualActionRequired: boolean;
  restricted: { at: string; reason: string } | null;
  workerTickAt: string | null;
};

export const EMPTY_GATEWAY_STATE: GatewayState = {
  status: null,
  statusAt: null,
  reason: null,
  lastWorkingAt: null,
  outageSince: null,
  recoveredAt: null,
  restartAttempts: [],
  manualActionRequired: false,
  restricted: null,
  workerTickAt: null,
};

export const RESTARTS_PER_HOUR = 3;
export const RESTART_COOLDOWN_MS = 5 * 60_000;
const FAILED_GRACE_MS = 5 * 60_000;
const STARTING_GRACE_MS = 15 * 60_000;
const UNREACHABLE_MANUAL_MS = 15 * 60_000;
const WORKER_STALE_MS = 5 * 60_000;
const HOUR_MS = 60 * 60_000;

/** Statuses a restart cannot fix: a person has to act. */
const MANUAL_REASONS: Record<string, string> = {
  STOPPED: "Session was stopped; start it from the WAHA dashboard.",
  SCAN_QR_CODE: "QR authentication required; scan the code in the WAHA dashboard.",
  PASSKEY_REQUIRED: "Passkey authentication required in the WAHA dashboard.",
  PASSKEY_CONFIRMATION_REQUIRED: "Passkey confirmation required in the WAHA dashboard.",
  MISSING: "Session does not exist on the gateway.",
  UNAUTHORIZED: "Gateway rejected the API key.",
  NOT_CONFIGURED: "WhatsApp gateway is not configured on this service.",
};

function label(observation: GatewayObservation): string {
  return observation.kind === "status" ? observation.status : observation.kind.toUpperCase();
}

function recentAttempts(state: GatewayState, now: Date): string[] {
  return state.restartAttempts.filter((iso) => now.getTime() - Date.parse(iso) < HOUR_MS);
}

export function applyObservation(prev: GatewayState, observation: GatewayObservation, now: Date) {
  const status = label(observation);
  const iso = now.toISOString();
  const events: string[] = [];
  const attempts = recentAttempts(prev, now);
  const base = { ...prev, status, statusAt: iso, restartAttempts: attempts };

  if (status === "WORKING") {
    if (prev.outageSince) events.push("recovered");
    const state: GatewayState = {
      ...base,
      reason: null,
      lastWorkingAt: iso,
      outageSince: null,
      recoveredAt: prev.outageSince ? iso : prev.recoveredAt,
      manualActionRequired: false,
    };
    return { state, sendable: !prev.restricted, restart: false, events };
  }

  if (!prev.outageSince) events.push("down");
  const outageSince = prev.outageSince ?? iso;
  const outageMs = now.getTime() - Date.parse(outageSince);
  let reason = MANUAL_REASONS[status] ?? null;
  let manual = reason !== null;
  let restart = false;

  if (!manual && observation.kind === "unreachable") {
    reason = "WhatsApp gateway is unreachable.";
    manual = outageMs >= UNREACHABLE_MANUAL_MS;
  } else if (!manual) {
    reason = `Session status ${status}.`;
    const grace = status === "STARTING" ? STARTING_GRACE_MS : FAILED_GRACE_MS;
    if (outageMs >= grace) {
      const last = attempts.length ? Date.parse(attempts[attempts.length - 1]) : null;
      if (attempts.length >= RESTARTS_PER_HOUR) {
        manual = true;
        reason = `Session status ${status}; automatic restart limit reached.`;
      } else if (last === null || now.getTime() - last >= RESTART_COOLDOWN_MS) {
        restart = true;
      }
    }
  }
  if (manual && !prev.manualActionRequired) events.push("manual_action");

  const state: GatewayState = { ...base, reason, outageSince, manualActionRequired: manual };
  return { state, sendable: false, restart, events };
}

export function recordRestart(state: GatewayState, now: Date): GatewayState {
  return { ...state, restartAttempts: [...recentAttempts(state, now), now.toISOString()] };
}

/** session.status webhook: applied only when newer than what is stored; never restarts. */
export function applySessionEvent(prev: GatewayState, status: string, at: Date): GatewayState | null {
  if (prev.statusAt && Date.parse(prev.statusAt) > at.getTime()) return null;
  return applyObservation(prev, { kind: "status", status }, at).state;
}

export type GatewayAlertReason = "DOWN" | "MANUAL" | "RESTRICTED" | "WORKER_STALE";

/** What the Admin dashboard banner shows; null when nothing needs attention. */
export function gatewayAlert(state: GatewayState | null, now: Date): { reasons: GatewayAlertReason[] } | null {
  if (!state) return null;
  const reasons: GatewayAlertReason[] = [];
  if (state.outageSince) reasons.push("DOWN");
  if (state.manualActionRequired) reasons.push("MANUAL");
  if (state.restricted) reasons.push("RESTRICTED");
  if (!state.workerTickAt || now.getTime() - Date.parse(state.workerTickAt) >= WORKER_STALE_MS) reasons.push("WORKER_STALE");
  return reasons.length ? { reasons } : null;
}
