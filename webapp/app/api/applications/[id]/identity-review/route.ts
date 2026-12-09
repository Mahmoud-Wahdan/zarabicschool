import { NextResponse } from "next/server";
import { z } from "zod";

import { supervisorDecisionGuard } from "../../../../../lib/applications/supervisor-scope";
import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";

import {
  errorResponse,
  isSameOrigin,
  isUuidParam,
} from "../../../../../lib/request";

import {
  ApplicationIdentityResolutionError,
  resolveApplicationIdentity,
} from "../../../../../lib/trials/application-identity-resolution";

export const runtime = "nodejs";

const identityReviewSchema = z.object({
  action: z.enum([
    "VERIFIED_NO_LINK",
    "VERIFIED_LINKED",
  ]),

  reason: z.string().trim().min(1).max(1000),

  existingUserId: z.guid().optional(),
});

export async function POST(
  request: Request,
  { params }: {
    params: Promise<{ id: string }>;
  },
) {
  if (!isSameOrigin(request.headers)) {
    return errorResponse(
      403,
      "ORIGIN_NOT_ALLOWED",
      "Request origin is not allowed.",
    );
  }

  const { user, error } =
    await requireApiRoles(["ADMIN", "SUPERVISOR"]);

  if (error) return error;

  const { id } = await params;

  if (!isUuidParam(id)) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Invalid identifier.",
    );
  }
  // Batch 5 B5-15 (Q11): identity review is part of deciding a Student/Guardian application.
  const scopeError = await supervisorDecisionGuard(user, id);
  if (scopeError) return scopeError;

  const parsed = identityReviewSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return errorResponse(
      400,
      "VALIDATION_ERROR",
      "Invalid identity review.",
      parsed.error.flatten().fieldErrors as Record<
        string,
        string[]
      >,
    );
  }

  try {
    const resolution =
      await resolveApplicationIdentity(parsed.data);

    return await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id
        FROM applications
        WHERE id = ${id}::uuid
          AND academy_id = ${user.academyId}::uuid
        FOR UPDATE
      `;

      const application =
        await tx.application.findFirst({
          where: {
            id,
            academyId: user.academyId,
          },
          select: {
            id: true,
            applicationType: true,
            status: true,
            identityReviewStatus: true,
          },
        });

      if (!application) {
        return errorResponse(
          404,
          "APPLICATION_NOT_FOUND",
          "Application not found.",
        );
      }

      if (
        application.status !== "NEW" &&
        application.status !== "REVIEWED"
      ) {
        return errorResponse(
          409,
          "ALREADY_PROCESSED",
          "This application is already approved or rejected.",
        );
      }

      if (
        application.identityReviewStatus ===
        "NOT_REQUIRED"
      ) {
        return errorResponse(
          409,
          "IDENTITY_REVIEW_NOT_REQUIRED",
          "This application does not require identity review.",
        );
      }

      if (resolution.status === "VERIFIED_LINKED") {
        if (
          application.applicationType !== "STUDENT"
        ) {
          return errorResponse(
            400,
            "IDENTITY_LINK_INVALID",
            "Existing-account linking is currently supported for Student applications only.",
          );
        }

        const existing = await tx.user.findFirst({
          where: {
            id: resolution.existingUserId!,
            academyId: user.academyId,
            role: "STUDENT",
            isActive: true,
          },
          select: {
            id: true,
            studentProfile: {
              select: {
                id: true,
                academyId: true,
              },
            },
          },
        });

        if (
          !existing ||
          !existing.studentProfile ||
          existing.studentProfile.academyId !==
            user.academyId
        ) {
          return errorResponse(
            404,
            "IDENTITY_USER_NOT_FOUND",
            "A valid existing Student was not found in this academy.",
          );
        }
      }

      const updated =
        await tx.application.updateMany({
          where: {
            id: application.id,
            academyId: user.academyId,
            status: {
              in: ["NEW", "REVIEWED"],
            },
          },
          data: {
            identityReviewStatus: resolution.status,

            identityReviewReason: resolution.reason,

            identityReviewedById: user.id,

            identityReviewedAt: new Date(),

            identityResolvedUserId:
              resolution.existingUserId ?? null,
          },
        });

      if (updated.count !== 1) {
        return errorResponse(
          409,
          "ALREADY_PROCESSED",
          "The application could not be updated.",
        );
      }

      return NextResponse.json({
        data: resolution,
      });
    });
  } catch (cause) {
    if (
      cause instanceof
      ApplicationIdentityResolutionError
    ) {
      return errorResponse(
        400,
        cause.code,
        cause.message,
      );
    }

    throw cause;
  }
}