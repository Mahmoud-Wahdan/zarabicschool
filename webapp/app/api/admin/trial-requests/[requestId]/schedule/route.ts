import { NextResponse } from "next/server";
import { requireApiRoles } from "../../../../../../lib/dal";
import { prisma } from "../../../../../../lib/prisma";
import { SchedulingValidationError } from "../../../../../../lib/scheduling/checks";
import { createTrialSession, TrialSchedulingError } from "../../../../../../lib/trials/scheduling";
import { trialScheduleSchema } from "../../../../../../lib/validation/trial";
import { isUuidParam, requireSameOrigin, errorResponse } from "../../../../../../lib/request";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { requestId } = await params;
  if (!isUuidParam(requestId)) return errorResponse(400, "VALIDATION_ERROR", "Invalid trial request identifier.");
  const parsed = trialScheduleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid trial schedule.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  try {
    const session = await prisma.$transaction((tx) => createTrialSession(tx, {
      actorId: user.id,
      actorRole: user.role,
      academyId: user.academyId,
      requestId,
      teacherId: parsed.data.teacherId,
      subjectId: parsed.data.subjectId,
      scheduledStart: new Date(parsed.data.scheduledStart),
      scheduledEnd: new Date(parsed.data.scheduledEnd),
      timezone: parsed.data.timezone,
      zoomJoinUrl: parsed.data.zoomJoinUrl,
      zoomHostUrl: parsed.data.zoomHostUrl,
      assignmentOverrideReason: parsed.data.assignmentOverrideReason,
    }));
    return NextResponse.json({ data: session }, { status: 201 });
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
    if (cause instanceof TrialSchedulingError) {
      const status = cause.code === "TRIAL_REQUEST_NOT_FOUND" ? 404 : 409;
      return errorResponse(status, cause.code, cause.message);
    }
    throw cause;
  }
}
