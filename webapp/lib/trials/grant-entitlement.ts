import type { Prisma } from "../../generated/prisma/client";

export class TrialGrantError extends Error {
  constructor(
    public readonly code: "INVALID_TRIAL_GRANT_REASON",
    message: string,
  ) {
    super(message);
  }
}

export async function grantAutomaticTrialEntitlement(
  tx: Prisma.TransactionClient,
  input: { academyId: string; studentId: string; actorId: string },
) {
  const existing = await tx.trialEntitlement.findFirst({
    where: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "AUTOMATIC_NEW_STUDENT",
    },
  });
  if (existing) return existing;

  const entitlement = await tx.trialEntitlement.create({
    data: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantedById: input.actorId,
    },
  });
  await tx.trialEvent.create({
    data: {
      entitlementId: entitlement.id,
      actorUserId: input.actorId,
      eventType: "ENTITLEMENT_GRANTED",
    },
  });
  return entitlement;
}

export async function grantAdditionalTrialEntitlement(
  tx: Prisma.TransactionClient,
  input: { academyId: string; studentId: string; actorId: string; reason: string },
) {
  const reason = input.reason.trim();
  if (!reason) {
    throw new TrialGrantError(
      "INVALID_TRIAL_GRANT_REASON",
      "An Admin reason is required for an additional trial opportunity.",
    );
  }
  const entitlement = await tx.trialEntitlement.create({
    data: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "ADMIN_AUTHORIZED",
      status: "AVAILABLE",
      grantReason: reason,
      grantedById: input.actorId,
    },
  });
  await tx.trialEvent.create({
    data: {
      entitlementId: entitlement.id,
      actorUserId: input.actorId,
      eventType: "ADDITIONAL_OPPORTUNITY_GRANTED",
      reason,
    },
  });
  return entitlement;
}
