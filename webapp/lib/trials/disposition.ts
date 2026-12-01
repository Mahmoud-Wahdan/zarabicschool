import type { Prisma } from "../../generated/prisma/client";
import { grantAdditionalTrialEntitlement } from "./grant-entitlement";

export class TrialDispositionError extends Error {
  constructor(
    public readonly code: "TRIAL_ENTITLEMENT_NOT_FOUND" | "INVALID_TRIAL_DISPOSITION_REASON",
    message: string,
  ) {
    super(message);
  }
}

export async function disposeNoShowTrial(
  tx: Prisma.TransactionClient,
  input: {
    academyId: string;
    entitlementId: string;
    actorId: string;
    action: "CLOSE" | "GRANT_ADDITIONAL";
    reason: string;
  },
) {
  const reason = input.reason.trim();
  if (!reason) {
    throw new TrialDispositionError(
      "INVALID_TRIAL_DISPOSITION_REASON",
      "A reason is required to dispose of a trial no-show.",
    );
  }
  const claimed = await tx.trialEntitlement.updateMany({
    where: { id: input.entitlementId, academyId: input.academyId, status: "REVIEW_REQUIRED" },
    data: { status: "CLOSED" },
  });
  if (claimed.count !== 1) {
    throw new TrialDispositionError(
      "TRIAL_ENTITLEMENT_NOT_FOUND",
      "The trial entitlement was not found or is not awaiting no-show disposition.",
    );
  }
  const entitlement = await tx.trialEntitlement.findUnique({
    where: { id: input.entitlementId },
    select: { id: true, academyId: true, studentId: true },
  });
  if (!entitlement) {
    throw new TrialDispositionError(
      "TRIAL_ENTITLEMENT_NOT_FOUND",
      "The trial entitlement was not found after the disposition claim.",
    );
  }

  if (input.action === "CLOSE") {
    await tx.trialEvent.create({
      data: {
        entitlementId: entitlement.id,
        actorUserId: input.actorId,
        eventType: "NO_SHOW_CLOSED",
        reason,
      },
    });
    return entitlement;
  }

  await tx.trialEvent.create({
    data: {
      entitlementId: entitlement.id,
      actorUserId: input.actorId,
      eventType: "NO_SHOW_CLOSED",
      reason,
    },
  });
  return grantAdditionalTrialEntitlement(tx, {
    academyId: input.academyId,
    studentId: entitlement.studentId,
    actorId: input.actorId,
    reason,
  });
}
