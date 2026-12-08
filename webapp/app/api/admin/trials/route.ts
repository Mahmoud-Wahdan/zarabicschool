import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRoles } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { isUuidParam, errorResponse, requireSameOrigin } from "../../../../lib/request";
import { SchedulingValidationError } from "../../../../lib/scheduling/checks";
import { getTrialEligibility } from "../../../../lib/trials/eligibility";
import { grantAdditionalTrialEntitlement, grantAutomaticTrialEntitlement, TrialGrantError } from "../../../../lib/trials/grant-entitlement";
import { createTrialSession, TrialSchedulingError } from "../../../../lib/trials/scheduling";
import { trialScheduleSchema } from "../../../../lib/validation/trial";

export const runtime = "nodejs";

const grantSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("GRANT"), studentId: z.guid() }),
  z.object({
    action: z.literal("GRANT_ADDITIONAL"),
    studentId: z.guid(),
    reason: z.string().trim().min(1).max(1000),
  }),
  trialScheduleSchema.extend({
    action: z.literal("SCHEDULE"),
    entitlementId: z.guid(),
  }),
]);

class AdminTrialGrantError extends Error {
  constructor(
    public readonly code: "STUDENT_NOT_FOUND" | "TRIAL_NOT_ELIGIBLE" | "TRIAL_ENTITLEMENT_AVAILABLE",
    message: string,
  ) {
    super(message);
  }
}

export async function GET(request: Request) {
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;

  const studentId = new URL(request.url).searchParams.get("studentId");
  const cursor = new URL(request.url).searchParams.get("cursor");
  if (studentId && !isUuidParam(studentId)) {
    return errorResponse(400, "VALIDATION_ERROR", "Invalid student identifier.");
  }
  if (cursor && !isUuidParam(cursor)) {
    return errorResponse(400, "VALIDATION_ERROR", "Invalid trial pagination cursor.");
  }

  const entitlements = await prisma.trialEntitlement.findMany({
    where: { academyId: user.academyId, ...(studentId ? { studentId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      studentId: true,
      source: true,
      status: true,
      grantReason: true,
      createdAt: true,
      student: { select: { id: true, user: { select: { displayName: true, phone: true } } } },
      bookingRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, preferredStartAt: true, timezone: true, status: true, decisionReason: true } },
      trialSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, cancelledAt: true, completedAt: true, sessionStudent: { select: { studentId: true, session: { select: { id: true, scheduledStart: true, scheduledEnd: true, timezone: true, status: true, teacherId: true, teacher: { select: { user: { select: { displayName: true } } } }, subjectId: true, subject: { select: { nameAr: true, nameEn: true } }, zoomJoinUrl: true, zoomHostUrl: true } } } } } },
      events: {
        where: user.role === "ADMIN" ? {} : { eventType: { not: "CONVERSION_CONFIRMED" } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, eventType: true, reason: true, createdAt: true, actorUserId: true },
      },
    },
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const reportPairs = entitlements.flatMap((entitlement) => entitlement.trialSessions.map((trialSession) => ({
    studentId: trialSession.sessionStudent.studentId,
    sessionId: trialSession.sessionStudent.session.id,
  })));
  const reports = reportPairs.length
    ? await prisma.report.findMany({
      where: { academyId: user.academyId, OR: reportPairs },
      orderBy: { submittedAt: "desc" },
      select: { id: true, sessionId: true, studentId: true, status: true, attendanceOutcome: true, summary: true, homework: true, rejectionReason: true, submittedAt: true },
    })
    : [];
  const reportBySessionStudent = new Map<string, (typeof reports)[number]>();
  for (const report of reports) {
    const key = `${report.sessionId}:${report.studentId}`;
    if (!reportBySessionStudent.has(key)) reportBySessionStudent.set(key, report);
  }
  const data = entitlements.map((entitlement) => ({
    ...entitlement,
    trialSessions: entitlement.trialSessions.map((trialSession) => ({
      ...trialSession,
      sessionStudent: {
        ...trialSession.sessionStudent,
        session: {
          ...trialSession.sessionStudent.session,
          reports: [reportBySessionStudent.get(`${trialSession.sessionStudent.session.id}:${trialSession.sessionStudent.studentId}`)].filter(Boolean),
        },
      },
    })),
  }));
  if (!studentId) {
    return NextResponse.json({
      data,
      nextCursor: entitlements.length === 100 ? entitlements[entitlements.length - 1]?.id ?? null : null,
    });
  }

  const student = await prisma.student.findFirst({
    where: { id: studentId, academyId: user.academyId },
    select: { id: true },
  });
  if (!student) return errorResponse(404, "STUDENT_NOT_FOUND", "Student was not found.");
  const eligibility = await prisma.$transaction((tx) => getTrialEligibility(tx, {
    academyId: user.academyId,
    studentId,
  }));
  return NextResponse.json({
    data,
    eligibility: {
      eligible: eligibility.eligible,
      reason: eligibility.reason,
      existingEntitlementId: eligibility.existingEntitlement?.id ?? null,
    },
  });
}

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;

  const parsed = grantSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid trial entitlement grant.",
        fields: parsed.error.flatten().fieldErrors,
      },
    }, { status: 400 });
  }
  const data = parsed.data;

  try {
    if (data.action === "SCHEDULE") {
      const session = await prisma.$transaction((tx) => createTrialSession(tx, {
        actorId: user.id,
        actorRole: user.role,
        academyId: user.academyId,
        entitlementId: data.entitlementId,
        teacherId: data.teacherId,
        subjectId: data.subjectId,
        scheduledStart: new Date(data.scheduledStart),
        scheduledEnd: new Date(data.scheduledEnd),
        timezone: data.timezone,
        zoomJoinUrl: data.zoomJoinUrl,
        zoomHostUrl: data.zoomHostUrl,
        assignmentOverrideReason: data.assignmentOverrideReason,
      }));
      return NextResponse.json({ data: session }, { status: 201 });
    }
    if (user.role !== "ADMIN") {
      return errorResponse(403, "FORBIDDEN", "Only an Admin can grant trial entitlements.");
    }

    const entitlement = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM students WHERE id = ${data.studentId}::uuid AND academy_id = ${user.academyId}::uuid FOR UPDATE`;
      const student = await tx.student.findFirst({
        where: { id: data.studentId, academyId: user.academyId },
        select: { id: true },
      });
      if (!student) {
        throw new AdminTrialGrantError("STUDENT_NOT_FOUND", "Student was not found.");
      }

      const available = await tx.trialEntitlement.findFirst({
        where: { academyId: user.academyId, studentId: student.id, status: "AVAILABLE" },
        orderBy: { createdAt: "asc" },
      });
      if (available) {
        if (data.action === "GRANT_ADDITIONAL") {
          throw new AdminTrialGrantError(
            "TRIAL_ENTITLEMENT_AVAILABLE",
            "Use the existing available trial entitlement before granting an additional opportunity.",
          );
        }
        return available;
      }

      if (data.action === "GRANT_ADDITIONAL") {
        return grantAdditionalTrialEntitlement(tx, {
          academyId: user.academyId,
          studentId: student.id,
          actorId: user.id,
          reason: data.reason,
        });
      }
      const automatic = await grantAutomaticTrialEntitlement(tx, {
        academyId: user.academyId,
        studentId: student.id,
        actorId: user.id,
      });
      if (!automatic) {
        throw new AdminTrialGrantError(
          "TRIAL_NOT_ELIGIBLE",
          "Student has paid or trial history and is not eligible for an automatic trial.",
        );
      }
      return automatic;
    });
    return NextResponse.json({ data: entitlement }, { status: 201 });
  } catch (cause) {
    if (cause instanceof SchedulingValidationError) {
      return NextResponse.json({
        error: {
          code: cause.code,
          message: cause.message,
          ...(cause.studentIds ? { studentIds: cause.studentIds } : {}),
        },
      }, { status: 409 });
    }
    if (cause instanceof AdminTrialGrantError) {
      const status = cause.code === "STUDENT_NOT_FOUND" ? 404 : 409;
      return errorResponse(status, cause.code, cause.message);
    }
    if (cause instanceof TrialSchedulingError) {
      const status = cause.code === "TRIAL_ENTITLEMENT_NOT_FOUND" ? 404
        : cause.code === "INVALID_TRIAL_ZOOM_URL" || cause.code === "INVALID_TRIAL_SESSION_TIME" ? 400
          : 409;
      return errorResponse(status, cause.code, cause.message);
    }
    if (cause instanceof TrialGrantError) {
      return errorResponse(400, cause.code, cause.message);
    }
    throw cause;
  }
}
