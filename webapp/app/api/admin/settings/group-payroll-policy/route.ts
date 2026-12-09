import { NextResponse } from "next/server";
import { z } from "zod";

import { requireSensitiveStepUp } from "../../../../../lib/auth/step-up";
import { requireApiRole } from "../../../../../lib/dal";
import { GROUP_PAYROLL_POLICIES, GROUP_PAYROLL_POLICY_KEY } from "../../../../../lib/payroll/group-policy";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";

const bodySchema = z.object({ policy: z.enum(GROUP_PAYROLL_POLICIES) });

/**
 * Batch 5 D5: the academy's group session teacher pay policy. Admin only, password-confirmed (a financial
 * policy). Applies to group pay decided after the change; existing credits are never recalculated.
 */
export async function PUT(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("ADMIN");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Choose a supported group payroll policy.");
  const stepUp = await requireSensitiveStepUp(request, user, { financial: true });
  if (stepUp) return stepUp;

  const { policy } = parsed.data;
  const academyId = user.academyId;
  const key = GROUP_PAYROLL_POLICY_KEY;
  await prisma.academySetting.upsert({
    where: { academyId_key: { academyId, key } },
    create: { academyId, key, value: policy },
    update: { value: policy },
  });
  return NextResponse.json({ data: { policy } });
}
