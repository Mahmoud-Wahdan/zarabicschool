import { NextResponse } from "next/server";
import { requireApiRoles } from "../../../lib/dal";
import { prisma } from "../../../lib/prisma";
import { createTrialRequest, TrialRequestError } from "../../../lib/trials/requests";
import { trialRequestSchema } from "../../../lib/validation/trial";
import { errorResponse, requireSameOrigin } from "../../../lib/request";
import { ensureAutomaticTrialEntitlement } from "../../../lib/trials/eligibility";

export const runtime = "nodejs";

export async function GET() {
  const { user, error } = await requireApiRoles(["STUDENT", "GUARDIAN"]);
  if (error) return error;

  const entitlements = await prisma.$transaction(async (tx) => {
    const students = await tx.student.findMany({
      where: {
        academyId: user.academyId,
        user: { isActive: true },
        ...(user.role === "STUDENT"
          ? { userId: user.id }
          : { guardian: { userId: user.id } }),
      },
      select: { id: true },
    });
    for (const student of students) {
      await ensureAutomaticTrialEntitlement(tx, {
        academyId: user.academyId,
        studentId: student.id,
        actorId: user.id,
      });
    }

    return tx.trialEntitlement.findMany({
      where: {
        academyId: user.academyId,
        ...(user.role === "STUDENT"
          ? { student: { userId: user.id } }
          : { student: { guardian: { userId: user.id } } }),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        studentId: true,
        status: true,
        createdAt: true,
        bookingRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, preferredStartAt: true, timezone: true, status: true } },
        trialSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, cancelledAt: true, completedAt: true, sessionStudent: { select: { session: { select: { id: true, scheduledStart: true, scheduledEnd: true, status: true } } } } } },
      },
    });
  });
  return NextResponse.json({ data: entitlements });
}

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["STUDENT", "GUARDIAN"]);
  if (error) return error;
  const parsed = trialRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid trial request.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }
  if (user.role !== "STUDENT" && user.role !== "GUARDIAN") {
    return errorResponse(403, "FORBIDDEN", "Only a Student or linked Guardian can request a trial.");
  }
  const trialRequesterRole = user.role as "STUDENT" | "GUARDIAN";
  try {
    const created = await prisma.$transaction((tx) => createTrialRequest(tx, {
      actorUserId: user.id,
      role: trialRequesterRole,
      academyId: user.academyId,
      studentId: parsed.data.studentId,
      preferredStartAt: new Date(parsed.data.preferredStartAt),
      timezone: parsed.data.timezone,
    }));
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (cause) {
    if (cause instanceof TrialRequestError) {
      const status = cause.code === "TRIAL_REQUEST_CONFLICT" ? 409 : cause.code === "TRIAL_STUDENT_FORBIDDEN" ? 403 : cause.code === "TRIAL_REQUEST_TIME_INVALID" ? 400 : 404;
      return errorResponse(status, cause.code, cause.message);
    }
    throw cause;
  }
}
