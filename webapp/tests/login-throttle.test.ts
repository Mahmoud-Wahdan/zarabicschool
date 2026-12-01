import {
  getLoginBlockStatus,
  logLoginBlock,
  recordLoginFailure,
  recordLoginSuccess,
} from "../lib/auth/login-throttle";
import { getClientIp } from "../lib/request";
import { resetRateLimits } from "../lib/rate-limit";

const startTime = new Date("2026-11-30T12:00:00.000Z");
const minute = 60 * 1000;
let originalTrustedProxyHops: string | undefined;

beforeEach(() => {
  originalTrustedProxyHops = process.env.TRUSTED_PROXY_HOPS;
  jest.useFakeTimers();
  jest.setSystemTime(startTime);
  resetRateLimits();
});

afterEach(() => {
  resetRateLimits();
  jest.useRealTimers();
  if (originalTrustedProxyHops === undefined) {
    delete process.env.TRUSTED_PROXY_HOPS;
  } else {
    process.env.TRUSTED_PROXY_HOPS = originalTrustedProxyHops;
  }
});

test("reports the normalized username-address bucket after three failures until its lockout expires", () => {
  recordLoginFailure("Teacher.User", "203.0.113.1");
  recordLoginFailure("Teacher.User", "203.0.113.1");

  expect(getLoginBlockStatus("teacher.user", "203.0.113.1")).toBeNull();

  recordLoginFailure("Teacher.User", "203.0.113.1");
  expect(getLoginBlockStatus(" teacher.user ", "203.0.113.1")).toEqual({
    blocked: true,
    buckets: [
      {
        bucket: "username_ip",
        reason: "USERNAME_AND_IP_FAILURE_THRESHOLD",
        failedAttempts: 3,
        remainingLockoutMs: 15 * minute,
      },
    ],
  });

  jest.advanceTimersByTime(15 * minute);
  expect(getLoginBlockStatus("teacher.user", "203.0.113.1")).toBeNull();
});

test("reports an address lockout shared across different usernames", () => {
  process.env.TRUSTED_PROXY_HOPS = "1";
  const address = getClientIp(undefined);
  expect(address).toBe("unknown");

  for (let attempt = 0; attempt < 20; attempt += 1) {
    recordLoginFailure(`teacher${attempt}`, address);
  }

  expect(getLoginBlockStatus("different-user", getClientIp(undefined))).toEqual({
    blocked: true,
    buckets: [
      {
        bucket: "ip",
        reason: "IP_FAILURE_THRESHOLD",
        failedAttempts: 20,
        remainingLockoutMs: 10 * minute,
      },
    ],
  });
});

test("uses the trusted rightmost X-Forwarded-For hop and x-real-ip fallback", () => {
  process.env.TRUSTED_PROXY_HOPS = "1";

  expect(
    getClientIp(
      new Headers({ "x-forwarded-for": "198.51.100.10, 203.0.113.10" }),
    ),
  ).toBe("203.0.113.10");
  expect(getClientIp(new Headers({ "x-real-ip": "203.0.113.11" }))).toBe(
    "203.0.113.11",
  );
});

test("reports a username lockout across different addresses and success does not clear it", () => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    recordLoginFailure("teacher.user", `203.0.113.${attempt + 1}`);
  }

  recordLoginSuccess("TEACHER.USER", "203.0.113.50");
  expect(getLoginBlockStatus(" teacher.user ", "203.0.113.50")).toEqual({
    blocked: true,
    buckets: [
      {
        bucket: "username",
        reason: "USERNAME_FAILURE_THRESHOLD",
        failedAttempts: 50,
        remainingLockoutMs: 15 * minute,
      },
    ],
  });
});

test("reports every active bucket with static labels and no identity or address values", () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    recordLoginFailure("private-user@example.test", "203.0.113.3");
  }
  for (let attempt = 0; attempt < 17; attempt += 1) {
    recordLoginFailure(`other-user-${attempt}`, "203.0.113.3");
  }

  const status = getLoginBlockStatus("private-user@example.test", "203.0.113.3");
  expect(status).toEqual({
    blocked: true,
    buckets: [
      {
        bucket: "username_ip",
        reason: "USERNAME_AND_IP_FAILURE_THRESHOLD",
        failedAttempts: 3,
        remainingLockoutMs: 15 * minute,
      },
      {
        bucket: "ip",
        reason: "IP_FAILURE_THRESHOLD",
        failedAttempts: 20,
        remainingLockoutMs: 10 * minute,
      },
    ],
  });
  expect(JSON.stringify(status)).not.toContain("private-user");
  expect(JSON.stringify(status)).not.toContain("203.0.113.3");
});

test("reports remaining lockout time as it counts down", () => {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    recordLoginFailure("teacher", "203.0.113.4");
  }

  jest.advanceTimersByTime(4 * minute);
  expect(getLoginBlockStatus("teacher", "203.0.113.4")?.buckets[0].remainingLockoutMs).toBe(
    11 * minute,
  );
});

test.each(["[AUTH] LOGIN_BLOCKED", "[AUTH] USER_BLOCKED"] as const)(
  "logs a correlated %s diagnostic without user or address identifiers",
  (event) => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      recordLoginFailure("private-user@example.test", "203.0.113.5");
    }

    const status = getLoginBlockStatus("private-user@example.test", "203.0.113.5");
    if (!status) throw new Error("Expected the test login to be blocked.");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    logLoginBlock(event);

    const record = JSON.parse(String(warn.mock.calls[0][0]));
    expect(record).toMatchObject({
      level: "WARN",
      event: event === "[AUTH] LOGIN_BLOCKED" ? "auth.login.blocked" : "auth.user.blocked",
      requestId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      ),
      errorCategory: "authentication",
      authFailureCategory: "rate_limited",
    });
    expect(String(warn.mock.calls[0][0])).not.toContain("private-user@example.test");
    expect(String(warn.mock.calls[0][0])).not.toContain("203.0.113.5");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("private-user");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("203.0.113.5");
    warn.mockRestore();
  },
);
