import { NextResponse } from "next/server";

import { Prisma } from "../../../../../generated/prisma/client";
import { requireSensitiveStepUp } from "../../../../../lib/auth/step-up";
import { requireApiRoles } from "../../../../../lib/dal";
import { requireSameOrigin } from "../../../../../lib/request";
import { prisma } from "../../../../../lib/prisma";
import { teacherRatePolicyCreateSchema } from "../../../../../lib/validation/financial";

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  // Batch 5 D2: teacher rates needs a password confirmed in the last 5 minutes.
  const stepUp = await requireSensitiveStepUp(request, user, { financial: true });
  if (stepUp) return stepUp;

  const parsed = teacherRatePolicyCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid teacher rate policy.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }

  const teacher = await prisma.teacher.findFirst({
    where: { id: parsed.data.teacherId, academyId: user.academyId },
    select: { id: true },
  });
  if (!teacher) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Teacher not found." } }, { status: 404 });

  const effectiveFrom = new Date(parsed.data.effectiveFrom);
  const applicableDefault = await prisma.academyTeacherRate.findFirst({
    where: { academyId: user.academyId, effectiveFrom: { lte: effectiveFrom } },
    orderBy: { effectiveFrom: "desc" },
    select: { id: true },
  });
  if (!applicableDefault) {
    return NextResponse.json({ error: { code: "NO_DEFAULT_RATE", message: "Configure an academy default rate that applies at this date before returning this teacher to the default policy." } }, { status: 409 });
  }

  const existing = await prisma.teacherRatePolicyEvent.findFirst({
    where: { academyId: user.academyId, teacherId: teacher.id, effectiveFrom },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json({ error: { code: "POLICY_ALREADY_EXISTS", message: "A teacher rate policy already exists with this effective date." } }, { status: 409 });
  }

  try {
    const event = await prisma.teacherRatePolicyEvent.create({
      data: {
        academyId: user.academyId,
        teacherId: teacher.id,
        effectiveFrom,
        policyType: "ACADEMY_DEFAULT",
        teacherRateId: null,
        createdById: user.id,
      },
      select: { id: true, teacherId: true, effectiveFrom: true, policyType: true, createdAt: true },
    });
    return NextResponse.json({ data: event }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return NextResponse.json({ error: { code: "POLICY_ALREADY_EXISTS", message: "A teacher rate policy already exists with this effective date." } }, { status: 409 });
    }
    throw cause;
  }
}
