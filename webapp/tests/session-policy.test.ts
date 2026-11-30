import { decode } from "next-auth/jwt";
import { encodeSessionJwt, getSessionMaxAge } from "../lib/auth/session-policy";

describe("getSessionMaxAge", () => {
  test.each(["TEACHER", "STUDENT", "GUARDIAN"])(
    "allows an opted-in %s session to persist for 30 days",
    (role) => {
      expect(getSessionMaxAge(role, true, false)).toBe(30 * 24 * 60 * 60);
    },
  );

  test.each(["ADMIN", "SUPERVISOR"])(
    "keeps an opted-in %s session at the normal 8-hour policy",
    (role) => {
      expect(getSessionMaxAge(role, true, false)).toBe(8 * 60 * 60);
    },
  );

  test("keeps an unchecked session at the normal 8-hour policy", () => {
    expect(getSessionMaxAge("TEACHER", false, false)).toBe(8 * 60 * 60);
  });

  test("keeps a forced-password-change session at the normal 8-hour policy", () => {
    expect(getSessionMaxAge("STUDENT", true, true)).toBe(8 * 60 * 60);
  });

  test.each([undefined, "UNKNOWN"])(
    "uses the normal policy when the role is %s",
    (role) => {
      expect(getSessionMaxAge(role, true, false)).toBe(8 * 60 * 60);
    },
  );

  test.each([
    ["TEACHER", true, false, 30 * 24 * 60 * 60],
    ["ADMIN", true, false, 8 * 60 * 60],
    ["STUDENT", true, true, 8 * 60 * 60],
  ] as const)("encodes %s with the policy-specific JWT expiration", async (role, rememberMe, mustChangePassword, age) => {
    const secret = "local-session-policy-test-secret";
    const issuedAt = Math.floor(Date.now() / 1000);
    const encoded = await encodeSessionJwt({
      secret,
      token: {
        role,
        rememberMe,
        mustChangePassword,
      },
    });
    const decoded = await decode({ secret, token: encoded });

    expect(decoded?.exp).toBeGreaterThanOrEqual(issuedAt + age - 1);
    expect(decoded?.exp).toBeLessThanOrEqual(issuedAt + age + 1);
  });
});
