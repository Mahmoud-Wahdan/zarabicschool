import type { Prisma } from "../../generated/prisma/client";

export async function recordFirstPaidTrialConversion(
  tx: Prisma.TransactionClient,
  input: {
    academyId: string;
    studentId: string;
    invoiceId: string;
    invoiceStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED" | "VOID";
    confirmedAt: Date;
  },
): Promise<boolean> {
  if (input.invoiceStatus !== "PAID") return false;

  const existing = await tx.trialConversion.findFirst({
    where: { studentId: input.studentId, academyId: input.academyId },
    select: { id: true },
  });
  if (existing) return false;

  const entitlementCount = await tx.trialEntitlement.count({
    where: { academyId: input.academyId, studentId: input.studentId },
  });
  if (entitlementCount === 0) return false;

  const conversion = await tx.trialConversion.create({
    data: {
      academyId: input.academyId,
      studentId: input.studentId,
      invoiceId: input.invoiceId,
      confirmedAt: input.confirmedAt,
    },
  });

  const entitlement = await tx.trialEntitlement.findFirst({
    where: { academyId: input.academyId, studentId: input.studentId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (entitlement) {
    await tx.trialEvent.create({
      data: {
        entitlementId: entitlement.id,
        eventType: "CONVERSION_CONFIRMED",
        invoiceId: input.invoiceId,
      },
    });
  }
  return conversion !== null;
}
