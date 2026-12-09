/**
 * Batch 5 B5-16 / B5-17 (owner Q13): idle limits for Admin (30 min) and Supervisor (60 min) with passive polling
 * excluded, and a 5-minute step-up proof bound to the user, the sign-in, sessionVersion and the password change.
 */
jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({ prisma: {} }));

import { activityCookieValue, isIdleExpired, isPassiveRequest, readActivity } from "../lib/auth/idle";
import { isStepUpValid, stepUpCookieValue } from "../lib/auth/step-up";

const SECRET = "test-secret";
const now = Date.parse("2026-12-10T10:00:00Z");

describe("idle timeout", () => {
  test("Admin expires after 30 idle minutes, Supervisor after 60, other roles never", () => {
    expect(isIdleExpired({ role: "ADMIN", issuedAtSeconds: undefined, lastActivity: now - 29 * 60_000, now })).toBe(false);
    expect(isIdleExpired({ role: "ADMIN", issuedAtSeconds: undefined, lastActivity: now - 31 * 60_000, now })).toBe(true);
    expect(isIdleExpired({ role: "SUPERVISOR", issuedAtSeconds: undefined, lastActivity: now - 59 * 60_000, now })).toBe(false);
    expect(isIdleExpired({ role: "SUPERVISOR", issuedAtSeconds: undefined, lastActivity: now - 61 * 60_000, now })).toBe(true);
    expect(isIdleExpired({ role: "TEACHER", issuedAtSeconds: 0, lastActivity: null, now })).toBe(false);
  });

  test("without a valid marker the sign-in time counts, so deleting the cookie never extends a session", () => {
    expect(isIdleExpired({ role: "ADMIN", issuedAtSeconds: (now - 45 * 60_000) / 1000, lastActivity: null, now })).toBe(true);
  });

  test("the marker is bound to the user and cannot be forged", () => {
    const value = activityCookieValue("u1", new Date(now), SECRET);
    expect(readActivity(value, "u1", SECRET)).toBe(now);
    expect(readActivity(value, "u2", SECRET)).toBeNull();
    expect(readActivity(value.replace(String(now), String(now + 60_000)), "u1", SECRET)).toBeNull();
  });

  test("badge polling and the device time-zone sync are passive", () => {
    expect(isPassiveRequest("/api/notifications/badge")).toBe(true);
    expect(isPassiveRequest("/api/me/timezone")).toBe(true);
    expect(isPassiveRequest("/api/payroll/adjustments")).toBe(false);
  });
});

describe("step-up proof", () => {
  const binding = { userId: "u1", sessionId: "s1", sessionVersion: 3, passwordChangedAt: new Date("2026-12-01T00:00:00Z") };
  const issued = new Date(now);
  beforeAll(() => {
    process.env.NEXTAUTH_SECRET = SECRET;
  });

  test("valid for 5 minutes in the same sign-in", () => {
    const value = stepUpCookieValue(binding, issued);
    expect(isStepUpValid(value, binding, new Date(now + 4 * 60_000))).toBe(true);
    expect(isStepUpValid(value, binding, new Date(now + 6 * 60_000))).toBe(false);
  });

  test("a new sign-in, a revocation or a password change invalidates it", () => {
    const value = stepUpCookieValue(binding, issued);
    const at = new Date(now + 60_000);
    expect(isStepUpValid(value, { ...binding, sessionId: "s2" }, at)).toBe(false);
    expect(isStepUpValid(value, { ...binding, sessionVersion: 4 }, at)).toBe(false);
    expect(isStepUpValid(value, { ...binding, passwordChangedAt: new Date("2026-12-09T00:00:00Z") }, at)).toBe(false);
  });

  test("a tampered expiry is rejected", () => {
    const value = stepUpCookieValue(binding, issued);
    const parts = value.split(".");
    parts[parts.length - 2] = String(now + 3_600_000);
    expect(isStepUpValid(parts.join("."), binding, new Date(now + 10 * 60_000))).toBe(false);
  });
});
