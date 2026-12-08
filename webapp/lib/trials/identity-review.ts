import type { Prisma } from "../../generated/prisma/client";

export type ApplicationIdentityReview = {
  status: "NOT_REQUIRED" | "REVIEW_REQUIRED";
  reason: "PHONE_MATCH" | "EMAIL_MATCH" | "PHONE_EMAIL_CONFLICT" | null;
};

/**
 * Flags a public application whose phone or email already belongs to an active account
 * of the SAME role (DECISIONS: public trial identity resolution). Matches in other roles
 * are legitimate, e.g. a teacher who is also a guardian (owner directive 2026-12-06 §7),
 * and never require review. The review only flags; it never links or merges accounts.
 */
export async function resolveApplicationIdentityReview(
  tx: Prisma.TransactionClient,
  input: { academyId: string; phone: string; email?: string | null; role: "GUARDIAN" | "STUDENT" | "TEACHER" },
): Promise<ApplicationIdentityReview> {
  const scope = { academyId: input.academyId, role: input.role };
  const phoneMatches = await tx.user.findMany({
    where: { ...scope, phone: input.phone, isActive: true },
    select: { id: true },
  });
  const email = input.email?.trim().toLowerCase();
  const emailMatches = email
    ? await tx.user.findMany({
        where: { ...scope, email: { equals: email, mode: "insensitive" }, isActive: true },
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
