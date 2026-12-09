import { GROUP_SCHEDULING_DISABLED, groupSchedulingBlocked } from "../../../../../lib/sessions/group-scheduling";
import { NextResponse } from "next/server";

import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { runSerializable } from "../../../../../lib/credits/reservation";
import { createReplacementSession, enqueueReplacementJobs } from "../../../../../lib/scheduling/replacement";
import { SchedulingValidationError } from "../../../../../lib/scheduling/checks";
import { replacementSessionSchema } from "../../../../../lib/validation/management";
import { validateZoomUrl, zoomUrlReasonMessages } from "../../../../../lib/validation/zoom-url";
import { errorResponse, isUuidParam, requireSameOrigin } from "../../../../../lib/request";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id: sourceSessionId } = await params;
  if (!isUuidParam(sourceSessionId)) return errorResponse(400, "VALIDATION_ERROR", "Invalid identifier.");
  const parsed = replacementSessionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid replacement session details.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  const data = parsed.data;
  // B5-04 (A1, A3): a makeup replaces a MISSED or CANCELLED session, or an ended session for the students
  // recorded absent on it. Present students never get a makeup from it.
  const source = await prisma.session.findFirst({
    where: { id: sourceSessionId, academyId: user.academyId },
    select: { id: true, status: true, scheduledEnd: true, sessionType: true, students: { select: { studentId: true, attendanceStatus: true } } },
  });
  // Batch 5 D5: a makeup of an existing group booking continues it; a GROUP makeup of a private session would be a
  // new group session, refused while the academy has group sessions turned off.
  if (source && source.sessionType !== "GROUP" && (await groupSchedulingBlocked(user.academyId, data.sessionType))) {
    return NextResponse.json(GROUP_SCHEDULING_DISABLED, { status: 409 });
  }
  const absent = new Set(source?.students.filter((entry) => entry.attendanceStatus === "STUDENT_ABSENT").map((entry) => entry.studentId));
  const eligible = source && (
    source.status === "MISSED" ||
    source.status === "CANCELLED" ||
    (source.scheduledEnd.getTime() <= Date.now() && data.studentIds.every((studentId) => absent.has(studentId)))
  );
  if (!eligible) {
    return NextResponse.json({ error: { code: "MAKEUP_NOT_ELIGIBLE", message: "A makeup can be booked for a missed or cancelled session, or for a student recorded absent." } }, { status: 409 });
  }
  const start = new Date(data.scheduledStart);
  const end = new Date(data.scheduledEnd);
  const durationMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
  if (durationMinutes <= 0 || durationMinutes > 720) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Session duration must be between 1 and 720 minutes." } }, { status: 400 });
  const joinZoom = validateZoomUrl(data.zoomJoinUrl);
  if (!joinZoom.ok) {
    return NextResponse.json(
      { error: { code: "INVALID_ZOOM_URL", message: `${zoomUrlReasonMessages[joinZoom.reason]} This is a format check only; it does not verify that the meeting exists.` } },
      { status: 400 },
    );
  }
  if (data.zoomHostUrl) {
    const hostZoom = validateZoomUrl(data.zoomHostUrl);
    if (!hostZoom.ok) {
      return NextResponse.json(
        { error: { code: "INVALID_ZOOM_URL", message: `${zoomUrlReasonMessages[hostZoom.reason]} This is a format check only; it does not verify that the meeting exists.` } },
        { status: 400 },
      );
    }
  }
  try {
    const replacement = await runSerializable(async (tx) => {
      return createReplacementSession(tx, {
        academyId: user.academyId,
        actorId: user.id,
        actorRole: user.role,
        sourceSessionId,
        teacherId: data.teacherId,
        subjectId: data.subjectId,
        sessionType: data.sessionType,
        scheduledStart: start,
        scheduledEnd: end,
        timezone: data.timezone ?? user.timezone,
        zoomJoinUrl: data.zoomJoinUrl,
        zoomHostUrl: data.zoomHostUrl || null,
        studentIds: data.studentIds,
        assignmentOverrideReason: data.assignmentOverrideReason,
        windowOverrideReason: data.windowOverrideReason,
        packageApprovalReason: data.packageApprovalReason,
      });
    });
    // Notification jobs for the replacement's participants (Phase 5 review F-12) —
    // after commit; a failure here never rolls the replacement back.
    try {
      await enqueueReplacementJobs(replacement.id);
    } catch {
      // Reminder bookkeeping must never fail the scheduling action (the worker's
      // own scans remain the safety net for reminders).
    }
    return NextResponse.json({ data: replacement }, { status: 201 });
  } catch (cause) {
    if (cause instanceof SchedulingValidationError) {
      return NextResponse.json(
        {
          error: {
            code: cause.code,
            message: cause.message,
            ...(cause.studentIds ? { studentIds: cause.studentIds } : {}),
            ...cause.details,
          },
        },
        { status: 409 },
      );
    }
    throw cause;
  }
}
