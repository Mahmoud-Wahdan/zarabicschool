import { NextResponse } from "next/server";

import { Prisma } from "../../../../../generated/prisma/client";
import { requireSensitiveStepUp } from "../../../../../lib/auth/step-up";
import { requireApiRoles } from "../../../../../lib/dal";
import { requireSameOrigin } from "../../../../../lib/request";
import { prisma } from "../../../../../lib/prisma";
import { academyTeacherRateCreateSchema } from "../../../../../lib/validation/financial";

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  // Batch 5 D2: teacher rates needs a password confirmed in the last 5 minutes.
  const stepUp = await requireSensitiveStepUp(request, user, { financial: true });
  if (stepUp) return stepUp;

  const parsed = academyTeacherRateCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid academy default rate.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }

  const effectiveFrom = new Date(parsed.data.effectiveFrom);
  const existing = await prisma.academyTeacherRate.findFirst({
    where: { academyId: user.academyId, effectiveFrom },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: { code: "RATE_ALREADY_EXISTS", message: "An academy default rate already exists with this effective date." } }, { status: 409 });
  }

  try {
    const rate = await prisma.academyTeacherRate.create({
      data: {
        academyId: user.academyId,
        hourlyRateMinor: parsed.data.hourlyRateMinor,
        currency: parsed.data.currency,
        effectiveFrom,
        createdById: user.id,
      },
      select: { id: true, hourlyRateMinor: true, currency: true, effectiveFrom: true, createdAt: true },
    });
    return NextResponse.json({ data: rate }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return NextResponse.json({ error: { code: "RATE_ALREADY_EXISTS", message: "An academy default rate already exists with this effective date." } }, { status: 409 });
    }
    throw cause;
  }
}
