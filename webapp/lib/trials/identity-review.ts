import type { Prisma } from "../../generated/prisma/client";

export type ApplicationIdentityReview = {
  status: "NOT_REQUIRED" | "REVIEW_REQUIRED";
  reason: "PHONE_MATCH" | "EMAIL_MATCH" | "PHONE_EMAIL_CONFLICT" | null;
};

export async function resolveApplicationIdentityReview(
  tx: Prisma.TransactionClient,
  input: { academyId: string; phone: string; email?: string | null ;  role: "GUARDIAN" | "STUDENT" | "TEACHER";
 },
): Promise<ApplicationIdentityReview> {
  const phoneMatches = await tx.user.findMany({
    where: { academyId: input.academyId,  role: input.role,  email: {
    equals: input.email,
    mode: "insensitive", }, phone: input.phone, isActive: true },
    select: { id: true },
  });
  const emailMatches = input.email
    ? await tx.user.findMany({
        where: { academyId: input.academyId, email: input.email.trim().toLowerCase(), isActive: true },
        select: { id: true },
      })
    : [];

  const phoneIds = new Set(phoneMatches.map((row) => row.id));
  const emailIds = new Set(emailMatches.map((row) => row.id));
  const overlaps = [...phoneIds].filter((id) => emailIds.has(id));

  if (phoneIds.size > 0 && emailIds.size > 0 && overlaps.length === 0) {
    return { status: "REVIEW_REQUIRED", reason: "PHONE_EMAIL_CONFLICT" };
  }
  if (phoneIds.size > 0) {
    return { status: "REVIEW_REQUIRED", reason: "PHONE_MATCH" };
  }
  if (emailIds.size > 0) {
    return { status: "REVIEW_REQUIRED", reason: "EMAIL_MATCH" };
  }
  return { status: "NOT_REQUIRED", reason: null };
}
