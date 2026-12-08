import { NextResponse } from "next/server";

import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";

/**
 * Sign out of all devices (owner directive 2026-12-06 §6). Bumping the caller's own
 * sessionVersion makes every issued JWT stale — lib/dal rejects it on the next request,
 * including this browser's, which the client then signs out. The audit event is the
 * same SESSIONS_REVOKED action Admin revocation records, with the user as the actor.
 * No WhatsApp notice: the person asking is the account holder.
 */
export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  if (error) return error;

  const revoked = await prisma.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id: user.id, academyId: user.academyId, isActive: true },
      data: { sessionVersion: { increment: 1 } },
    });
    if (result.count === 0) return false;
    await tx.userSecurityEvent.create({
      data: { academyId: user.academyId, actorUserId: user.id, targetUserId: user.id, action: "SESSIONS_REVOKED" },
    });
    return true;
  });

  if (!revoked) return errorResponse(404, "NOT_FOUND", "User not found.");
  return NextResponse.json({ data: { success: true } });
}
