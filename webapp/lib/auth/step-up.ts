import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

import { prisma } from "../prisma";
import { recordSecurityEvent } from "../security/events";

/**
 * Step-up re-authentication (Batch 5 B5-17, owner Q13). A sensitive operation needs a password confirmation
 * made in the last STEP_UP_TTL_MS (5 minutes). The proof is a signed httpOnly cookie bound to the user, the
 * sign-in (JWT `sessionId`), `sessionVersion` and `passwordChangedAt`, so logging out (a new sign-in),
 * revocation and a password change all invalidate it. Routes call `requireStepUp`; the client asks for the
 * password when a route answers 403 STEP_UP_REQUIRED (app/_components/auth/step-up.tsx).
 */
export const STEP_UP_COOKIE = "zs_step_up";
export const STEP_UP_TTL_MS = 5 * 60 * 1000;

type Binding = { userId: string; sessionId: string; sessionVersion: number; passwordChangedAt: Date | null };

function payloadOf(binding: Binding, expiresAt: number) {
  return [binding.userId, binding.sessionId, binding.sessionVersion, binding.passwordChangedAt?.getTime() ?? 0, expiresAt].join(".");
}

function sign(payload: string): string {
  return createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "").update(`step-up:${payload}`).digest("base64url");
}

export function stepUpCookieValue(binding: Binding, now: Date): string {
  const payload = payloadOf(binding, now.getTime() + STEP_UP_TTL_MS);
  return `${payload}.${sign(payload)}`;
}

export function isStepUpValid(value: string | undefined, binding: Binding, now: Date): boolean {
  if (!value) return false;
  const cut = value.lastIndexOf(".");
  if (cut < 0) return false;
  const payload = value.slice(0, cut);
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(value.slice(cut + 1));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;
  const expiresAt = Number(payload.split(".").at(-1));
  if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) return false;
  return payload === payloadOf(binding, expiresAt);
}

/** The current sign-in's binding, or null when the request has no valid session. */
export async function stepUpBinding(request: NextRequest | Request, userId: string): Promise<Binding | null> {
  const token = await getToken({ req: request as NextRequest, secret: process.env.NEXTAUTH_SECRET });
  if (!token || token.sub !== userId || typeof token.sessionId !== "string") return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { sessionVersion: true, passwordChangedAt: true } });
  if (!user) return null;
  return { userId, sessionId: token.sessionId, sessionVersion: user.sessionVersion, passwordChangedAt: user.passwordChangedAt };
}

/** 403 STEP_UP_REQUIRED unless the caller confirmed the password in this sign-in within 5 minutes; null when allowed. */
export async function requireStepUp(request: NextRequest | Request, userId: string): Promise<NextResponse | null> {
  const binding = await stepUpBinding(request, userId);
  const cookie = (request as NextRequest).cookies?.get(STEP_UP_COOKIE)?.value;
  if (binding && isStepUpValid(cookie, binding, new Date())) return null;
  return NextResponse.json(
    { error: { code: "STEP_UP_REQUIRED", message: "Confirm your password to continue." } },
    { status: 403 },
  );
}

/**
 * Batch 5 D2 (owner final directive): the server-side guard for every listed sensitive operation (financial
 * operations, payment configuration, account management, critical settings). Same 5-minute proof as above;
 * a financial operation also leaves a FINANCIAL_OPERATION security event (actor and time only, no amounts)
 * once its step-up is accepted.
 */
export async function requireSensitiveStepUp(
  request: NextRequest | Request,
  actor: { id: string; academyId: string },
  options: { financial?: boolean } = {},
): Promise<NextResponse | null> {
  const denied = await requireStepUp(request, actor.id);
  if (denied) return denied;
  if (options.financial) {
    await recordSecurityEvent({ academyId: actor.academyId, userId: actor.id, actorId: actor.id, action: "FINANCIAL_OPERATION" });
  }
  return null;
}
