import { NextResponse } from "next/server";

import { requireApiRole } from "../../../../../lib/dal";
import { loadGatewayState } from "../../../../../lib/messaging/gateway-store";
import { getWahaConfig, type WahaConfig } from "../../../../../lib/messaging/waha-config";

/**
 * GET /api/admin/whatsapp/health — ADMIN only (Supervisor 403).
 * Server-side probe of WAHA `GET /api/server/version` and `GET /api/sessions/{session}`,
 * plus the persisted supervision state (reason, last working connection, outage and
 * recovery times, restart attempts, worker heartbeat, restriction). The API key never
 * leaves the server; the response carries reachability, HTTP status and status words only.
 */
const PROBE_TIMEOUT_MS = 5000;

async function probe(url: string, config: WahaConfig) {
  try {
    const response = await fetch(url, {
      headers: { "X-Api-Key": config.apiKey, accept: "application/json" },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      cache: "no-store",
    });
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    return { reachable: true, httpStatus: response.status, body: response.ok ? body : null };
  } catch {
    return { reachable: false, httpStatus: null, body: null };
  }
}

const word = (value: unknown) => (typeof value === "string" ? value.slice(0, 40) : null);

export async function GET() {
  const { error } = await requireApiRole("ADMIN");
  if (error) return error;

  const config = getWahaConfig();
  const state = await loadGatewayState().catch(() => null);
  if (!config) return NextResponse.json({ data: { configured: false, gateway: null, session: null, state } });

  const version = await probe(`${config.baseUrl}/api/server/version`, config);
  const session = await probe(`${config.baseUrl}/api/sessions/${encodeURIComponent(config.session)}`, config);
  return NextResponse.json({
    data: {
      configured: true,
      gateway: {
        reachable: version.reachable,
        httpStatus: version.httpStatus,
        version: word(version.body?.version),
        engine: word(version.body?.engine),
        tier: word(version.body?.tier),
      },
      session: { name: config.session, reachable: session.reachable, httpStatus: session.httpStatus, status: word(session.body?.status) },
      state,
    },
  });
}
