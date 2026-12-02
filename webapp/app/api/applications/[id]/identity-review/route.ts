import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, isSameOrigin, isUuidParam } from "../../../../../lib/request";
import {
  ApplicationIdentityResolutionError,
  resolveApplicationIdentity,
} from "../../../../../lib/trials/application-identity-resolution";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request.headers)) {
    return errorResponse(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
  }
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return errorResponse(400, "VALIDATION_ERROR", "Invalid identifier.");
  const parsed = z.object({
    action: z.enum(["VERIFIED_NO_LINK", "VERIFIED_LINKED"]),
    reason: z.string().trim().min(1).max(1000),
    existingUserId: z.guid().optional(),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid identity review.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });

  try {
    const resolution = await resolveApplicationIdentity(parsed.data);
    const application = await prisma.application.findFirst({
      where: { id, academyId: user.academyId },
      select: { id: true },
    });
    if (!application) return errorResponse(404, "APPLICATION_NOT_FOUND", "Application not found.");

    if (resolution.existingUserId) {
      const existing = await prisma.user.findFirst({
        where: { id: resolution.existingUserId, academyId: user.academyId, isActive: true },
        select: { id: true },
      });
      if (!existing) return errorResponse(404, "IDENTITY_USER_NOT_FOUND", "The selected existing User was not found in this academy.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM applications WHERE id = ${application.id}::uuid AND academy_id = ${user.academyId}::uuid FOR UPDATE`;
      return tx.application.updateMany({
        where: { id: application.id, academyId: user.academyId, status: { in: ["NEW", "REVIEWED"] } },
        data: {
          identityReviewStatus: resolution.status,
          identityReviewReason: resolution.reason,
          identityReviewedById: user.id,
          identityReviewedAt: new Date(),
          ...(resolution.existingUserId ? { identityResolvedUserId: resolution.existingUserId } : {}),
        },
      });
    });
    if (updated.count !== 1) {
      return errorResponse(409, "ALREADY_PROCESSED", "This application is already approved or rejected.");
    }
    return NextResponse.json({ data: resolution });
  } catch (cause) {
    if (cause instanceof ApplicationIdentityResolutionError) {
      return errorResponse(400, cause.code, cause.message);
    }
    throw cause;
  }
}
