import { NextResponse } from "next/server";

import { requireSensitiveStepUp } from "../../../../lib/auth/step-up";
import { requireApiRoles } from "../../../../lib/dal";
import { createCustomTeacherRate } from "../../../../lib/payroll/rates";
import { prisma } from "../../../../lib/prisma";
import { Prisma } from "../../../../generated/prisma/client";
import { teacherRateCreateSchema } from "../../../../lib/validation/financial";
import { requireSameOrigin } from "../../../../lib/request";

/**
 * Admin-only custom rates. The effective-dated policy event is written atomically
 * with its rate so session settlement always observes a complete policy.
 */
export async function GET() {
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  const rates = await prisma.teacherRate.findMany({
    where: { academyId: user.academyId },
    orderBy: [{ teacherId: "asc" }, { effectiveFrom: "desc" }],
    select: {
      id: true,
      teacherId: true,
      hourlyRateMinor: true,
      currency: true,
      effectiveFrom: true,
      createdAt: true,
      teacher: { select: { user: { select: { displayName: true } } } },
    },
    take: 200,
  });
  return NextResponse.json({ data: rates });
}

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  // Batch 5 D2: teacher rates needs a password confirmed in the last 5 minutes.
  const stepUp = await requireSensitiveStepUp(request, user, { financial: true });
  if (stepUp) return stepUp;
  const parsed = teacherRateCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid teacher rate.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }
  const teacher = await prisma.teacher.findFirst({
    where: { id: parsed.data.teacherId, academyId: user.academyId },
    select: { id: true },
  });
  if (!teacher) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Teacher not found." } }, { status: 404 });
  try {
    const rate = await prisma.$transaction((tx) =>
      createCustomTeacherRate(tx, {
        academyId: user.academyId,
        teacherId: teacher.id,
        hourlyRateMinor: parsed.data.hourlyRateMinor,
        currency: parsed.data.currency,
        effectiveFrom: new Date(parsed.data.effectiveFrom),
        createdById: user.id,
      }),
    );
    return NextResponse.json({ data: { ...rate, teacherId: teacher.id } }, { status: 201 });
  } catch (cause) {
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return NextResponse.json({ error: { code: "RATE_ALREADY_EXISTS", message: "A rate with this effective date already exists." } }, { status: 409 });
    }
    throw cause;
  }
}
