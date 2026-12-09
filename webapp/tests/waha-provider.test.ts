/**
 * Batch 6: WAHA GOWS adapter. fetch is replaced per test; no network. The result
 * contract is the one the worker already relies on (waiting / uncertain / transient /
 * permanent), so the queue's retry and no-resend rules stay unchanged.
 */
import { DELIVERY_UNCONFIRMED } from "../lib/messaging/errors";
import { WahaProvider } from "../lib/messaging/waha-provider";

jest.mock("server-only", () => ({}));
jest.mock("../lib/config/platform-url", () => ({ platformUrl: (path: string) => `https://school.example${path}` }));

const recipient = { userId: "u1", phone: "01012345678", preferredLanguage: "en" };
const ENV = { WAHA_URL: "http://waha.railway.internal:3000/", WAHA_API_KEY: "key-1", WAHA_SESSION: "primary" };
const saved = { ...process.env };

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function mockFetch(...responses: (Response | Error)[]) {
  const fn = jest.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected fetch");
    if (!(next instanceof Response)) throw next;
    return next;
  });
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

const working = () => json(200, { name: "primary", status: "WORKING" });

beforeEach(() => {
  process.env = { ...saved, ...ENV };
});
afterAll(() => {
  process.env = saved;
});

test("waits (never fails permanently) when WAHA is not configured", async () => {
  delete process.env.WAHA_URL;
  const fetchMock = mockFetch();
  const result = await new WahaProvider().sendText(recipient, "hi");
  expect(result).toMatchObject({ ok: false, waitingForSession: true, transient: true });
  expect(fetchMock).not.toHaveBeenCalled();
});

test("checks the session, then sends through POST /api/sendText with the API key", async () => {
  const fetchMock = mockFetch(working(), json(201, { id: "true_201012345678@c.us_ABC" }));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toEqual({ ok: true, providerMessageId: "true_201012345678@c.us_ABC", providerSessionId: "primary" });
  const [probeUrl, probeInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(probeUrl).toBe("http://waha.railway.internal:3000/api/sessions/primary");
  expect((probeInit.headers as Record<string, string>)["X-Api-Key"]).toBe("key-1");
  const [sendUrl, sendInit] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
  expect(sendUrl).toBe("http://waha.railway.internal:3000/api/sendText");
  expect(sendInit.method).toBe("POST");
  expect(JSON.parse(String(sendInit.body))).toEqual({ session: "primary", chatId: "201012345678@c.us", text: "hello" });
});

test("accepts a serialized message id object", async () => {
  mockFetch(working(), json(200, { id: { _serialized: "true_x@c.us_ID2" } }));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: true, providerMessageId: "true_x@c.us_ID2" });
});

test.each(["STARTING", "FAILED", "SCAN_QR_CODE", "STOPPED"])("holds the job when the session is %s (nothing sent)", async (status) => {
  const fetchMock = mockFetch(json(200, { status }));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: false, waitingForSession: true });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("holds the job when the gateway is unreachable before sending", async () => {
  mockFetch(new Error("ECONNREFUSED"));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: false, waitingForSession: true });
});

test("an unauthorized session check is a permanent failure", async () => {
  mockFetch(json(401, {}));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result.ok).toBe(false);
  expect(result.transient).toBeFalsy();
  expect(result.waitingForSession).toBeFalsy();
});

test.each([
  ["a timeout", new DOMException("timed out", "TimeoutError")],
  ["a 502", json(502, {})],
  ["a 2xx without an id", json(201, {})],
])("treats %s after the send as unconfirmed (never re-sent)", async (_label, response) => {
  mockFetch(working(), response as Response | Error);
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: false, uncertain: true, error: DELIVERY_UNCONFIRMED });
});

test("a 429 is transient", async () => {
  mockFetch(working(), json(429, {}));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: false, transient: true });
  expect(result.uncertain).toBeFalsy();
});

test("another 4xx is permanent", async () => {
  mockFetch(working(), json(400, { message: "chatId is invalid" }));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result.ok).toBe(false);
  expect(result.transient).toBeFalsy();
  expect(result.restricted).toBeFalsy();
});

test("an account restriction is reported so sending can pause", async () => {
  mockFetch(working(), json(403, { message: "This account is temporarily banned" }));
  const result = await new WahaProvider().sendText(recipient, "hello");
  expect(result).toMatchObject({ ok: false, restricted: true });
});

test("a recipient without an addressable phone fails without any request", async () => {
  const fetchMock = mockFetch();
  const result = await new WahaProvider().sendText({ userId: "u1", phone: "12" }, "hello");
  expect(result.ok).toBe(false);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("sendCredentials composes the message and sends it", async () => {
  const fetchMock = mockFetch(working(), json(201, { id: "m-1" }));
  const result = await new WahaProvider().sendCredentials(recipient, { username: "user1", tempPassword: "Temp-123" });
  expect(result.ok).toBe(true);
  const body = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
  expect(body.text).toContain("user1");
});

describe("gateway supervision calls", () => {
  test.each([
    [json(200, { status: "WORKING" }), { kind: "status", status: "WORKING" }],
    [json(404, {}), { kind: "missing" }],
    [json(401, {}), { kind: "unauthorized" }],
    [new Error("down"), { kind: "unreachable" }],
  ])("observes the session", async (response, expected) => {
    mockFetch(response as Response | Error);
    expect(await new WahaProvider().observeSession()).toEqual(expected);
  });

  test("reports a missing configuration without a request", async () => {
    delete process.env.WAHA_API_KEY;
    const fetchMock = mockFetch();
    expect(await new WahaProvider().observeSession()).toEqual({ kind: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("restarts the session through POST /api/sessions/{session}/restart", async () => {
    const fetchMock = mockFetch(json(201, {}));
    expect(await new WahaProvider().restartSession()).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://waha.railway.internal:3000/api/sessions/primary/restart");
    expect(init.method).toBe("POST");
  });
});
