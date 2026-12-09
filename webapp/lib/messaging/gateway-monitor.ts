import "server-only";

import { logEvent } from "../observability/logger";
import { applyObservation, EMPTY_GATEWAY_STATE, recordRestart, type GatewayState } from "./gateway-state";
import { loadGatewayState, saveGatewayState } from "./gateway-store";
import type { MessagingProvider } from "./types";

/**
 * Once per worker tick, before any job is claimed (Batch 6): read the session, apply the
 * supervision policy, perform at most one bounded restart, persist the state with the
 * worker heartbeat. Not sendable → no job is claimed and every job stays PENDING.
 * A persistence error never blocks the decision; it is logged instead.
 */
function logStateFailure(cause: unknown) {
  logEvent({ level: "ERROR", event: "whatsapp.gateway.state_failed", service: "whatsapp", errorCategory: "database", cause });
}

async function load(): Promise<GatewayState> {
  try {
    return (await loadGatewayState()) ?? EMPTY_GATEWAY_STATE;
  } catch (cause) {
    logStateFailure(cause);
    return EMPTY_GATEWAY_STATE;
  }
}

async function save(state: GatewayState) {
  try {
    await saveGatewayState(state);
  } catch (cause) {
    logStateFailure(cause);
  }
}

export async function superviseGateway(provider: MessagingProvider, now: Date): Promise<{ sendable: boolean }> {
  if (!provider.observeSession) return { sendable: true };
  const prev = await load();
  const observation = await provider.observeSession();
  const result = applyObservation(prev, observation, now);
  let state = result.state;

  for (const event of result.events) {
    logEvent({
      level: event === "recovered" ? "INFO" : "ERROR",
      event: `whatsapp.gateway.${event}`,
      service: "whatsapp",
      errorCode: state.status ?? undefined,
      ...(event === "down" ? { serviceFailureCategory: observation.kind === "not_configured" ? "not_configured" : "upstream" } : {}),
    });
  }
  if (result.restart && provider.restartSession) {
    const ok = await provider.restartSession();
    state = recordRestart(state, now);
    logEvent({
      level: ok ? "WARN" : "ERROR",
      event: ok ? "whatsapp.gateway.restart" : "whatsapp.gateway.restart_failed",
      service: "whatsapp",
      errorCode: state.status ?? undefined,
      retryAttempt: state.restartAttempts.length,
    });
  }
  await save({ ...state, workerTickAt: now.toISOString() });
  return { sendable: result.sendable };
}

/** A send reported an account restriction: pause automatic sending until an Admin resumes it. */
export async function markGatewayRestricted(reason: string, now: Date): Promise<void> {
  const prev = await load();
  logEvent({ level: "ERROR", event: "whatsapp.send.restricted", service: "whatsapp" });
  await save({ ...prev, restricted: { at: now.toISOString(), reason } });
}

/** Admin "Resume sending": clears a restriction (the session itself is untouched). */
export async function clearGatewayRestriction(): Promise<void> {
  const prev = await loadGatewayState();
  if (!prev) return;
  await saveGatewayState({ ...prev, restricted: null });
  logEvent({ level: "INFO", event: "whatsapp.gateway.resumed", service: "whatsapp" });
}
