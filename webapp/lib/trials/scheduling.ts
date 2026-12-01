import type { Prisma } from "../../generated/prisma/client";
import { assertTeacherFree, resolveParticipants } from "../scheduling/checks";
import { validateZoomUrl } from "../validation/zoom-url";

export class TrialSchedulingError extends Error {
  constructor(
    public readonly code:
      | "TRIAL_REQUEST_NOT_FOUND"
      | "TRIAL_REQUEST_CONFLICT"
      | "INVALID_TRIAL_ZOOM_URL"
      | "INVALID_TRIAL_SESSION_TIME",
    message: string,
  ) {
    super(message);
  }
}

export async function createTrialSession(
  tx: Prisma.TransactionClient,
  input: {
    actorId: string;
    academyId: string;
    requestId: string;
    teacherId: string;
    subjectId: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    timezone: string;
    zoomJoinUrl: string;
    zoomHostUrl?: string;
    assignmentOverrideReason?: string;
  },
) {
  if (input.scheduledEnd <= input.scheduledStart) {
    throw new TrialSchedulingError("INVALID_TRIAL_SESSION_TIME", "The trial session end must be after its start.");
  }
  const durationMinutes = Math.round((input.scheduledEnd.getTime() - input.scheduledStart.getTime()) / 60000);
  if (durationMinutes < 1 || durationMinutes > 720) {
    throw new TrialSchedulingError(
      "INVALID_TRIAL_SESSION_TIME",
      "Session duration must be between 1 and 720 minutes.",
    );
  }
  if (input.scheduledStart.getTime() <= Date.now()) {
    throw new TrialSchedulingError("INVALID_TRIAL_SESSION_TIME", "The trial session start must be in the future.");
  }
  if (!validateZoomUrl(input.zoomJoinUrl).ok) {
    throw new TrialSchedulingError("INVALID_TRIAL_ZOOM_URL", "The trial join link is not a valid Zoom URL.");
  }
  if (input.zoomHostUrl && !validateZoomUrl(input.zoomHostUrl).ok) {
    throw new TrialSchedulingError("INVALID_TRIAL_ZOOM_URL", "The trial host link is not a valid Zoom URL.");
  }

  const request = await tx.trialBookingRequest.findFirst({
    where: { id: input.requestId, status: "PENDING", entitlement: { academyId: input.academyId } },
    select: {
      id: true,
      entitlementId: true,
      entitlement: {
        select: { id: true, academyId: true, studentId: true, status: true },
      },
    },
  });
  if (!request) {
    throw new TrialSchedulingError("TRIAL_REQUEST_NOT_FOUND", "The trial request was not found or is not pending.");
  }
  if (request.entitlement.status !== "AVAILABLE") {
    throw new TrialSchedulingError("TRIAL_REQUEST_CONFLICT", "The trial entitlement is no longer available.");
  }

  await resolveParticipants(tx, {
    academyId: input.academyId,
    teacherId: input.teacherId,
    subjectId: input.subjectId,
    studentIds: [request.entitlement.studentId],
    assignmentOverrideReason: input.assignmentOverrideReason,
  });
  await assertTeacherFree(tx, input.academyId, input.teacherId, input.scheduledStart, input.scheduledEnd);

  const session = await tx.session.create({
    data: {
      academyId: input.academyId,
      teacherId: input.teacherId,
      subjectId: input.subjectId,
      sessionType: "PRIVATE",
      scheduledStart: input.scheduledStart,
      scheduledEnd: input.scheduledEnd,
      durationMinutes,
      timezone: input.timezone,
      zoomJoinUrl: input.zoomJoinUrl,
      zoomHostUrl: input.zoomHostUrl || null,
      assignmentOverriddenById: input.assignmentOverrideReason ? input.actorId : null,
      assignmentOverrideReason: input.assignmentOverrideReason ?? null,
      createdById: input.actorId,
      students: { create: [{ studentId: request.entitlement.studentId }] },
    },
  });
  const sessionStudent = await tx.sessionStudent.findUnique({
    where: { sessionId_studentId: { sessionId: session.id, studentId: request.entitlement.studentId } },
    select: { id: true },
  });
  if (!sessionStudent) {
    throw new TrialSchedulingError("TRIAL_REQUEST_CONFLICT", "The trial SessionStudent could not be created.");
  }
  await tx.trialSession.create({
    data: {
      entitlementId: request.entitlementId,
      sessionStudentId: sessionStudent.id,
      status: "SCHEDULED",
    },
  });
  await tx.trialBookingRequest.update({
    where: { id: request.id },
    data: { status: "APPROVED", reviewedById: input.actorId },
  });
  await tx.trialEntitlement.update({
    where: { id: request.entitlementId },
    data: { status: "SCHEDULED" },
  });
  await tx.trialEvent.create({
    data: {
      entitlementId: request.entitlementId,
      actorUserId: input.actorId,
      eventType: "BOOKING_APPROVED",
      bookingRequestId: request.id,
    },
  });
  return session;
}
