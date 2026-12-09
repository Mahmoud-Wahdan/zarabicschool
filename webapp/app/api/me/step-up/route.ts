import bcrypt from "bcrypt";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { STEP_UP_COOKIE, STEP_UP_TTL_MS, stepUpBinding, stepUpCookieValue } from "../../../../lib/auth/step-up";
import { requireApiRoles } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { allowRequest } from "../../../../lib/rate-limit";
import { recordSecurityEvent } from "../../../../lib/security/events";
import { errorResponse, requireSameOrigin } from "../../../../lib/request";

/**
 * Batch 5 B5-17 (owner Q13): confirm the password for sensitive operations. Success sets a 5-minute proof
 * bound to this sign-in; failures are rate-limited per user and recorded without any secret (B5-18).
 */
const bodySchema = z.object({ password: z.string().min(1).max(200) });

export async function POST(request: NextRequest) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  if (error) return error;
  if (!allowRequest(`step-up:${user.id}`, 5, 10 * 60 * 1000)) {
    return errorResponse(429, "RATE_LIMITED", "Too many attempts. Try again later.");
  }
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Enter your password.");
  const record = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  const binding = await stepUpBinding(request, user.id);
  const valid = Boolean(record && binding && (await bcrypt.compare(parsed.data.password, record.passwordHash)));
  await recordSecurityEvent({ academyId: user.academyId, userId: user.id, actorId: user.id, action: valid ? "STEP_UP_CONFIRMED" : "STEP_UP_FAILED" });
  if (!valid || !binding) return errorResponse(401, "INVALID_PASSWORD", "The password is not correct.");
  const response = NextResponse.json({ data: { validForSeconds: STEP_UP_TTL_MS / 1000 } });
  response.cookies.set(STEP_UP_COOKIE, stepUpCookieValue(binding, new Date()), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: STEP_UP_TTL_MS / 1000,
  });
  return response;
}
