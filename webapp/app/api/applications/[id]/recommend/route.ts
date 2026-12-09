import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, isUuidParam, requireSameOrigin } from "../../../../../lib/request";

/**
 * Batch 5 B5-15 (owner Q11): the Supervisor (or the Admin) records a recommendation on a Teacher application.
 * It never hires, rejects or sets compensation — the Admin decides. A newer recommendation replaces the older.
 */
const bodySchema = z.object({
  recommendation: z.enum(["HIRE", "DO_NOT_HIRE"]),
  note: z.string().trim().min(5).max(2000),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return errorResponse(400, "VALIDATION_ERROR", "Invalid identifier.");
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Choose a recommendation and add a note of 5–2000 characters.");
  const updated = await prisma.application.updateMany({
    where: { id, academyId: user.academyId, applicationType: "TEACHER", status: { in: ["NEW", "REVIEWED"] } },
    data: {
      recommendation: parsed.data.recommendation,
      recommendationNote: parsed.data.note,
      recommendedById: user.id,
      recommendedAt: new Date(),
    },
  });
  if (updated.count !== 1) return errorResponse(409, "NOT_RECOMMENDABLE", "Only an open Teacher application can receive a recommendation.");
  return NextResponse.json({ data: { recommendation: parsed.data.recommendation } });
}
