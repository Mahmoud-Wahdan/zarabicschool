import { decode } from "next-auth/jwt";
import { NextResponse } from "next/server";

const SESSION_COOKIE_PATTERN =
  /^(?:__Secure-)?next-auth\.session-token(?:\.\d+)?$/;

function chunkOrder(name: string): number {
  const chunk = name.match(/\.(\d+)$/);
  return chunk ? Number(chunk[1]) : -1;
}

export async function synchronizeSessionCookieExpiry(
  response: Response,
  secret: string,
): Promise<NextResponse> {
  const synchronized = new NextResponse(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
  const sessionCookies = synchronized.cookies
    .getAll()
    .filter((cookie) => SESSION_COOKIE_PATTERN.test(cookie.name))
    .sort((left, right) => chunkOrder(left.name) - chunkOrder(right.name));
  const token = sessionCookies.map((cookie) => cookie.value).join("");

  if (!token) return synchronized;

  const decoded = await decode({ token, secret });
  if (!decoded || typeof decoded.exp !== "number") {
    throw new Error("NextAuth emitted a session cookie without a valid JWT expiry.");
  }

  const expires = new Date(decoded.exp * 1000);
  for (const cookie of sessionCookies) {
    synchronized.cookies.set({ ...cookie, expires });
  }

  return synchronized;
}
