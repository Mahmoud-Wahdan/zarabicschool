import { NextResponse } from "next/server";
import { requireApiRoles } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;

  const entitlements = await prisma.trialEntitlement.findMany({
    where: { academyId: user.academyId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      studentId: true,
      source: true,
      status: true,
      grantReason: true,
      createdAt: true,
      student: { select: { id: true, user: { select: { displayName: true } } } },
      bookingRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, preferredStartAt: true, timezone: true, status: true, decisionReason: true } },
      trialSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, cancelledAt: true, completedAt: true, sessionStudent: { select: { session: { select: { id: true, scheduledStart: true, scheduledEnd: true, status: true } } } } } },
    },
  });
  return NextResponse.json({ data: entitlements });
}
