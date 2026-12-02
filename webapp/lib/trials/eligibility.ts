import type { Prisma, TrialEntitlement } from "../../generated/prisma/client";

export type TrialEligibilityResult = {
  eligible: boolean;
  reason: "ELIGIBLE" | "PAID_HISTORY" | "TRIAL_HISTORY";
  existingEntitlement: TrialEntitlement | null;
};

export async function getTrialEligibility(
  tx: Prisma.TransactionClient,
  input: { academyId: string; studentId: string },
): Promise<TrialEligibilityResult> {
  const availableAutomatic = await tx.trialEntitlement.findFirst({
    where: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
    },
  });
  if (availableAutomatic) {
    return { eligible: true, reason: "ELIGIBLE", existingEntitlement: availableAutomatic };
  }

  const [previousEntitlement, paidInvoice, paidLedgerEntry] = await Promise.all([
    tx.trialEntitlement.findFirst({
      where: { academyId: input.academyId, studentId: input.studentId },
      orderBy: { createdAt: "asc" },
    }),
    tx.invoice.findFirst({
      where: { academyId: input.academyId, studentId: input.studentId, status: "PAID" },
      select: { id: true },
    }),
    tx.subscriptionLedger.findFirst({
      where: {
        academyId: input.academyId,
        entryType: { in: ["INITIAL_PURCHASE", "SESSION_DEDUCTION"] },
        subscription: { is: { academyId: input.academyId, studentId: input.studentId } },
      },
      select: { id: true },
    }),
  ]);

  if (paidInvoice || paidLedgerEntry) {
    return { eligible: false, reason: "PAID_HISTORY", existingEntitlement: previousEntitlement };
  }
  if (previousEntitlement) {
    return { eligible: false, reason: "TRIAL_HISTORY", existingEntitlement: previousEntitlement };
  }
  return { eligible: true, reason: "ELIGIBLE", existingEntitlement: null };
}

export async function ensureAutomaticTrialEntitlement(
  tx: Prisma.TransactionClient,
  input: { academyId: string; studentId: string; actorId: string },
): Promise<TrialEntitlement | null> {
  const eligibility = await getTrialEligibility(tx, input);
  if (
    eligibility.existingEntitlement?.source === "AUTOMATIC_NEW_STUDENT" &&
    eligibility.existingEntitlement.status === "AVAILABLE"
  ) {
    return eligibility.existingEntitlement;
  }
  if (!eligibility.eligible) return null;

  const inserted = await tx.trialEntitlement.createMany({
    data: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantedById: input.actorId,
    },
    skipDuplicates: true,
  });
  const entitlement = await tx.trialEntitlement.findFirst({
    where: {
      academyId: input.academyId,
      studentId: input.studentId,
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
    },
  });
  if (!entitlement) return null;

  if (inserted.count === 1) {
    await tx.trialEvent.create({
      data: {
        entitlementId: entitlement.id,
        actorUserId: input.actorId,
        eventType: "ENTITLEMENT_GRANTED",
      },
    });
  }
  return entitlement;
}
