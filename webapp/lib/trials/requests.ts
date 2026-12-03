import type { Prisma } from "../../generated/prisma/client";
import { ensureAutomaticTrialEntitlement } from "./eligibility";
import {
  enqueueTrialNotification,
} from "../notifications/trial-jobs";createTrialRequest
export class TrialRequestError extends Error {
  constructor(
    public readonly code:
      | "TRIAL_STUDENT_FORBIDDEN"
      | "TRIAL_ENTITLEMENT_NOT_FOUND"
      | "TRIAL_REQUEST_CONFLICT"
      | "TRIAL_REQUEST_NOT_PENDING"
      | "TRIAL_REQUEST_NOT_FOUND"
      | "TRIAL_REQUEST_TIME_INVALID"
      | "TRIAL_REQUEST_REASON_REQUIRED",
    message: string,
  ) {
    super(message);
  }
}

export async function declineTrialBookingRequest(
  tx: Prisma.TransactionClient,
  input: {
    requestId: string;
    academyId: string;
    actorId: string;
    decisionReason?: string;
  },
) {
  const reason = input.decisionReason?.trim();
  if (!reason) {
    throw new TrialRequestError("TRIAL_REQUEST_REASON_REQUIRED", "A reason is required to decline a trial request.");
  }
  const claimed = await tx.trialBookingRequest.updateMany({
    where: {
      id: input.requestId,
      status: "PENDING",
      entitlement: { academyId: input.academyId },
    },
    data: {
      status: "DECLINED",
      reviewedById: input.actorId,
      decisionReason: reason,
    },
  });
  if (claimed.count !== 1) {
    throw new TrialRequestError(
      "TRIAL_REQUEST_NOT_PENDING",
      "This trial request is not pending and cannot be declined.",
    );
  }
const request = await tx.trialBookingRequest.findUnique({
  where: { id: input.requestId },
  select: {
    id: true,
    entitlementId: true,
    requestedByUserId: true,
  },
});
  if (!request) {
    throw new TrialRequestError("TRIAL_REQUEST_NOT_FOUND", "The trial request was not found.");
  }
  await tx.trialEntitlement.update({
    where: { id: request.entitlementId },
    data: { status: "AVAILABLE" },
  });
  await tx.trialEvent.create({
    data: {
      entitlementId: request.entitlementId,
      actorUserId: input.actorId,
      eventType: "BOOKING_DECLINED",
      bookingRequestId: request.id,
      reason,
    },
  });
  await enqueueTrialNotification(tx, {
  academyId: input.academyId,
  kind: "TRIAL_DECLINED",
  recipientUserIds: [request.requestedByUserId],
  referenceId: request.id,
});
  return request;
}

export async function createTrialRequest(
  tx: Prisma.TransactionClient,
  input: {
    actorUserId: string;
    role: "STUDENT" | "GUARDIAN";
    academyId: string;
    studentId: string;
    preferredStartAt: Date;
    timezone: string;
  },
) {
  if (input.preferredStartAt.getTime() <= Date.now()) {
    throw new TrialRequestError("TRIAL_REQUEST_TIME_INVALID", "The preferred trial time must be in the future.");
  }

  const student = await tx.student.findFirst({
    where: {
      id: input.studentId,
      academyId: input.academyId,
      user: { isActive: true },
      ...(input.role === "STUDENT" ? { userId: input.actorUserId } : {}),
      ...(input.role === "GUARDIAN"
        ? { guardian: { userId: input.actorUserId } }
        : {}),
    },
    select: { id: true },
  });
  if (!student) {
    throw new TrialRequestError(
      "TRIAL_STUDENT_FORBIDDEN",
      "The Student was not found or is not available to this account.",
    );
  }

  const availableEntitlement = await tx.trialEntitlement.findFirst({
    where: {
      academyId: input.academyId,
      studentId: student.id,
      status: "AVAILABLE",
    },
  });
  const entitlement =
    availableEntitlement ??
    (await ensureAutomaticTrialEntitlement(tx, {
      academyId: input.academyId,
      studentId: student.id,
      actorId: input.actorUserId,
    }));
  if (!entitlement) {
    throw new TrialRequestError(
      "TRIAL_ENTITLEMENT_NOT_FOUND",
      "There is no available trial opportunity for this Student.",
    );
  }

  const existing = await tx.trialBookingRequest.findFirst({
    where: { entitlementId: entitlement.id, status: "PENDING" },
    select: { id: true },
  });
  if (existing) {
    throw new TrialRequestError(
      "TRIAL_REQUEST_CONFLICT",
      "This Student already has an active trial request.",
    );
  }

  const inserted = await tx.trialBookingRequest.createMany({
    data: {
      entitlementId: entitlement.id,
      requestedByUserId: input.actorUserId,
      preferredStartAt: input.preferredStartAt,
      timezone: input.timezone,
      status: "PENDING",
    },
    skipDuplicates: true,
  });
  if (inserted.count !== 1) {
    throw new TrialRequestError(
      "TRIAL_REQUEST_CONFLICT",
      "This Student already has an active trial request.",
    );
  }
  const request = await tx.trialBookingRequest.findFirst({
    where: { entitlementId: entitlement.id, status: "PENDING" },
    orderBy: { createdAt: "desc" },
  });
  if (!request) {
    throw new Error("The new trial request could not be loaded after insertion.");
  }
await tx.trialEvent.create({
  data: {
    entitlementId: entitlement.id,
    actorUserId: input.actorUserId,
    eventType: "BOOKING_REQUESTED",
    bookingRequestId: request.id,
  },
});

const staff = await tx.user.findMany({
  where: {
    academyId: input.academyId,
    role: {
      in: ["ADMIN", "SUPERVISOR"],
    },
    isActive: true,
  },
  select: {
    id: true,
  },
});

await enqueueTrialNotification(tx, {
  academyId: input.academyId,
  kind: "TRIAL_REQUESTED",
  recipientUserIds: staff.map((user) => user.id),
  referenceId: request.id,
});

await enqueueTrialNotification(tx, {
  academyId: input.academyId,
  kind: "TRIAL_REQUEST_RECEIVED",
  recipientUserIds: [input.actorUserId],
  referenceId: request.id,
});

return request;}