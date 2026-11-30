import { decode, encode } from "next-auth/jwt";
import { NextResponse } from "next/server";
import { synchronizeSessionCookieExpiry } from "../lib/auth/session-cookie-expiry";

const secret = "local-cookie-expiry-test-secret";
const securityOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
};

function jwtExpiry(payload: Record<string, unknown> | null): number {
  if (typeof payload?.exp !== "number") {
    throw new Error("Encoded session JWT is missing exp.");
  }
  return payload.exp * 1000;
}

async function createToken() {
  return encode({
    secret,
    maxAge: 60 * 60,
    token: { sub: "user-1" },
  });
}

test("sets every session cookie expiry to the encrypted JWT expiry", async () => {
  const token = await createToken();
  const payload = await decode({ secret, token });
  const response = NextResponse.redirect("https://example.test/dashboard");
  response.cookies.set("__Secure-next-auth.session-token", token, {
    ...securityOptions,
    expires: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });

  const synchronized = await synchronizeSessionCookieExpiry(response, secret);
  const cookie = synchronized.cookies.get("__Secure-next-auth.session-token");
  const expectedExpiry = jwtExpiry(payload);

  const expiresAt = cookie?.expires;
  expect(expiresAt instanceof Date ? expiresAt.getTime() : expiresAt).toBe(
    expectedExpiry,
  );
  expect(cookie).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
  });
  expect(synchronized.headers.get("location")).toBe("https://example.test/dashboard");
});

test("synchronizes chunked session cookies without changing their security flags", async () => {
  const token = await createToken();
  const payload = await decode({ secret, token });
  const split = Math.floor(token.length / 2);
  const response = NextResponse.redirect("https://example.test/dashboard");
  response.cookies.set("__Secure-next-auth.session-token.0", token.slice(0, split), securityOptions);
  response.cookies.set("__Secure-next-auth.session-token.1", token.slice(split), securityOptions);

  const synchronized = await synchronizeSessionCookieExpiry(response, secret);
  const cookies = synchronized.cookies.getAll();
  const expectedExpiry = jwtExpiry(payload);

  expect(cookies).toHaveLength(2);
  expect(cookies.map((cookie) => {
    const expiresAt = cookie.expires;
    return expiresAt instanceof Date ? expiresAt.getTime() : expiresAt;
  })).toEqual([expectedExpiry, expectedExpiry]);
  expect(cookies.every((cookie) => cookie.httpOnly && cookie.secure && cookie.path === "/")).toBe(true);
});

test("leaves a sign-out clearing cookie untouched", async () => {
  const response = NextResponse.json({ ok: true });
  response.cookies.set("next-auth.session-token", "", {
    ...securityOptions,
    maxAge: 0,
  });

  const synchronized = await synchronizeSessionCookieExpiry(response, secret);

  const setCookie = synchronized.headers.get("set-cookie");
  expect(setCookie).toContain("next-auth.session-token=;");
  expect(setCookie).toContain("Max-Age=0");
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("Secure");
});
