import type { Prisma } from "../../generated/prisma/client";
import { enqueueSessionJobs } from "../notifications/session-jobs";
import { recordSessionEvent } from "../sessions/events";
import { assertTeacherFree, resolveParticipants } from "../scheduling/checks";
import { validateZoomUrl } from "../validation/zoom-url";
import {
  enqueueTrialNotification,
} from "../notifications/trial-jobs";
export class TrialSchedulingError extends Error {
  constructor(
    public readonly code:
      | "TRIAL_REQUEST_NOT_FOUND"
      | "TRIAL_REQUEST_CONFLICT"
      | "TRIAL_ENTITLEMENT_NOT_FOUND"
      | "INVALID_TRIAL_ZOOM_URL"
      | "INVALID_TRIAL_SESSION_TIME",
    message: string,
  ) {
    super(message);
  }
}

type TrialSessionScheduleInput = {
  actorId: string;
  /** The actor's role, recorded in the session history. */
  actorRole: string;
  academyId: string;
  teacherId: string;
  subjectId: string;
  scheduledStart: Date;
  scheduledEnd: Date;
  timezone: string;
  zoomJoinUrl: string;
  zoomHostUrl?: string;
  assignmentOverrideReason?: string;
} & (
  | { requestId: string; entitlementId?: never }
  | { requestId?: never; entitlementId: string }
);

export async function createTrialSession(
  tx: Prisma.TransactionClient,
  input: TrialSessionScheduleInput,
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

  let bookingRequest: { id: string; entitlementId: string } | null = null;
  let entitlement: { id: string; academyId: string; studentId: string; status: string } | null = null;
  if ("requestId" in input && input.requestId) {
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
    bookingRequest = { id: request.id, entitlementId: request.entitlementId };
    entitlement = request.entitlement;
  } else {
    entitlement = await tx.trialEntitlement.findFirst({
      where: { id: input.entitlementId, academyId: input.academyId },
      select: { id: true, academyId: true, studentId: true, status: true },
    });
    if (!entitlement) {
      throw new TrialSchedulingError("TRIAL_ENTITLEMENT_NOT_FOUND", "The trial entitlement was not found.");
    }
  }
  if (entitlement.status !== "AVAILABLE") {
    throw new TrialSchedulingError("TRIAL_REQUEST_CONFLICT", "The trial entitlement is no longer available.");
  }

  await resolveParticipants(tx, {
    academyId: input.academyId,
    teacherId: input.teacherId,
    subjectId: input.subjectId,
    studentIds: [entitlement.studentId],
    assignmentOverrideReason: input.assignmentOverrideReason,
  });
  await assertTeacherFree(tx, input.academyId, input.teacherId, input.scheduledStart, input.scheduledEnd);

  const claim = await tx.trialEntitlement.updateMany({
    where: { id: entitlement.id, academyId: input.academyId, status: "AVAILABLE" },
    data: { status: "SCHEDULED" },
  });
  if (claim.count !== 1) {
    throw new TrialSchedulingError("TRIAL_REQUEST_CONFLICT", "The trial entitlement is no longer available.");
  }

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
      students: { create: [{ studentId: entitlement.studentId }] },
    },
  });
  const recipients = await tx.session.findUniqueOrThrow({
    where: { id: session.id },
    select: {
      teacher: { select: { userId: true } },
      students: {
        select: {
          student: {
            select: {
              userId: true,
              guardian: { select: { userId: true } },
            },
          },
        },
      },
    },
  });
  await enqueueSessionJobs(
    tx,
    input.academyId,
    session.id,
    input.scheduledStart,
    recipients.teacher.userId,
    recipients.students.map(({ student }) => student.userId),
    recipients.students.flatMap(({ student }) => student.guardian ? [student.guardian.userId] : []),
  );
  await recordSessionEvent(tx, {
    academyId: input.academyId,
    sessionId: session.id,
    eventType: "CREATED",
    actor: { userId: input.actorId, role: input.actorRole },
    after: { scheduledStart: input.scheduledStart.toISOString(), scheduledEnd: input.scheduledEnd.toISOString(), teacherId: input.teacherId, subjectId: input.subjectId },
    refs: { studentId: entitlement.studentId },
  });
  const sessionStudent = await tx.sessionStudent.findUnique({
    where: { sessionId_studentId: { sessionId: session.id, studentId: entitlement.studentId } },
    select: { id: true },
  });
  if (!sessionStudent) {
    throw new TrialSchedulingError("TRIAL_REQUEST_CONFLICT", "The trial SessionStudent could not be created.");
  }
  const trialSession = await tx.trialSession.create({
    data: {
      entitlementId: entitlement.id,
      sessionStudentId: sessionStudent.id,
      status: "SCHEDULED",
    },
  });
  if (bookingRequest) {
    await tx.trialBookingRequest.update({
      where: { id: bookingRequest.id },
      data: { status: "APPROVED", reviewedById: input.actorId },
    });
  }
  await tx.trialEvent.create({
    data: {
      entitlementId: entitlement.id,
      actorUserId: input.actorId,
      eventType: bookingRequest ? "BOOKING_APPROVED" : "SESSION_SCHEDULED",
      trialSessionId: trialSession.id,
      ...(bookingRequest ? { bookingRequestId: bookingRequest.id } : {}),
    },
  });
  const trialRecipientIds = [
  recipients.teacher.userId,

  ...recipients.students.map(
    ({ student }) => student.userId,
  ),

  ...recipients.students.flatMap(
    ({ student }) =>
      student.guardian
        ? [student.guardian.userId]
        : [],
  ),
];

await enqueueTrialNotification(tx, {
  academyId: input.academyId,
  kind: "TRIAL_SCHEDULED",
  recipientUserIds: trialRecipientIds,
  referenceId: trialSession.id,
  sessionId: session.id,
});
  return session;
}
