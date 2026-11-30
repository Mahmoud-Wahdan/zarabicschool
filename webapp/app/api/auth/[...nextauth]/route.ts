import NextAuth from "next-auth";
import type { NextRequest } from "next/server";

import { authOptions } from "../../../../lib/auth";
import { synchronizeSessionCookieExpiry } from "../../../../lib/auth/session-cookie-expiry";

const nextAuthHandler = NextAuth(authOptions);

type RouteContext = { params: Promise<{ nextauth: string[] }> };

async function handler(request: NextRequest, context: RouteContext) {
  const response = await nextAuthHandler(request, context);
  const secret =
    authOptions.secret ??
    process.env.NEXTAUTH_SECRET ??
    process.env.AUTH_SECRET;

  if (!secret) {
    throw new Error("NEXTAUTH_SECRET or AUTH_SECRET is required.");
  }

  return synchronizeSessionCookieExpiry(response, secret);
}

export { handler as GET, handler as POST };
