/**
 * Batch 6: Admin WhatsApp gateway routes. GET /api/admin/whatsapp/health probes WAHA
 * server-side (version + session) and returns the supervision state — never the key.
 * POST /api/admin/whatsapp/gateway {action:"resume"} clears an account restriction.
 */
import { NextResponse } from "next/server";

import { GET } from "../app/api/admin/whatsapp/health/route";
import { POST } from "../app/api/admin/whatsapp/gateway/route";
import { requireApiRole } from "../lib/dal";
import { clearGatewayRestriction } from "../lib/messaging/gateway-monitor";
import { EMPTY_GATEWAY_STATE } from "../lib/messaging/gateway-state";
import { loadGatewayState } from "../lib/messaging/gateway-store";

jest.mock("server-only", () => ({}));
jest.mock("../lib/dal", () => ({ requireApiRole: jest.fn() }));
jest.mock("../lib/messaging/gateway-store", () => ({ loadGatewayState: jest.fn() }));
jest.mock("../lib/messaging/gateway-monitor", () => ({ clearGatewayRestriction: jest.fn() }));

const saved = { ...process.env };
const admin = { id: "admin", role: "ADMIN", academyId: "academy" };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env = { ...saved, WAHA_URL: "https://waha.example", WAHA_API_KEY: "secret-key", WAHA_SESSION: "primary", APP_PUBLIC_URL: "https://school.example" };
  jest.mocked(requireApiRole).mockResolvedValue({ user: admin, error: null } as never);
  jest.mocked(loadGatewayState).mockResolvedValue({ ...EMPTY_GATEWAY_STATE, status: "WORKING" });
});
afterAll(() => {
  process.env = saved;
});

test("health: non-Admins get the guard's error", async () => {
  jest.mocked(requireApiRole).mockResolvedValue({ user: null, error: NextResponse.json({}, { status: 403 }) } as never);
  expect((await GET()).status).toBe(403);
});

test("health: version, session status and stored state; the key is never echoed", async () => {
  const fetchMock = jest.fn(async (url: string) => url.endsWith("/api/server/version")
    ? json(200, { version: "2026.11.1", engine: "GOWS", tier: "PLUS" })
    : json(200, { name: "primary", status: "WORKING", me: { id: "201000000000@c.us" } }));
  global.fetch = fetchMock as unknown as typeof fetch;
  const response = await GET();
  const text = await response.text();
  expect(JSON.parse(text).data).toEqual({
    configured: true,
    gateway: { reachable: true, httpStatus: 200, version: "2026.11.1", engine: "GOWS", tier: "PLUS" },
    session: { name: "primary", reachable: true, httpStatus: 200, status: "WORKING" },
    state: expect.objectContaining({ status: "WORKING" }),
  });
  expect(text).not.toContain("secret-key");
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "https://waha.example/api/server/version",
    "https://waha.example/api/sessions/primary",
  ]);
});

test("health: an unconfigured server reports it without probing", async () => {
  delete process.env.WAHA_URL;
  global.fetch = jest.fn() as unknown as typeof fetch;
  const body = await (await GET()).json();
  expect(body.data).toMatchObject({ configured: false, gateway: null, session: null });
  expect(global.fetch).not.toHaveBeenCalled();
});

function post(body: unknown, origin = "https://school.example") {
  return new Request("https://school.example/api/admin/whatsapp/gateway", {
    method: "POST",
    headers: { "content-type": "application/json", origin, host: "school.example" },
    body: JSON.stringify(body),
  });
}

test("resume: clears the restriction for an Admin", async () => {
  const response = await POST(post({ action: "resume" }));
  expect(response.status).toBe(200);
  expect(clearGatewayRestriction).toHaveBeenCalledTimes(1);
});

test("resume: refuses other origins, other roles and unknown actions", async () => {
  expect((await POST(post({ action: "resume" }, "https://evil.example"))).status).toBe(403);
  expect((await POST(post({ action: "restart" }))).status).toBe(400);
  jest.mocked(requireApiRole).mockResolvedValue({ user: null, error: NextResponse.json({}, { status: 403 }) } as never);
  expect((await POST(post({ action: "resume" }))).status).toBe(403);
  expect(clearGatewayRestriction).not.toHaveBeenCalled();
});
