export class ApplicationIdentityResolutionError extends Error {
  constructor(
    public readonly code:
      | "IDENTITY_RESOLUTION_REASON_REQUIRED"
      | "IDENTITY_LINK_USER_REQUIRED",
    message: string,
  ) {
    super(message);
  }
}

export async function resolveApplicationIdentity(input: {
  action: "VERIFIED_NO_LINK" | "VERIFIED_LINKED";
  reason: string;
  existingUserId?: string;
}) {
  const reason = input.reason.trim();
  if (!reason) {
    throw new ApplicationIdentityResolutionError(
      "IDENTITY_RESOLUTION_REASON_REQUIRED",
      "A staff reason is required to resolve application identity.",
    );
  }
  if (input.action === "VERIFIED_LINKED" && !input.existingUserId) {
    throw new ApplicationIdentityResolutionError(
      "IDENTITY_LINK_USER_REQUIRED",
      "A verified existing User must be selected before linking.",
    );
  }
  return {
    status: input.action,
    existingUserId: input.action === "VERIFIED_LINKED" ? input.existingUserId! : null,
    reason,
  };
}

export function validateLinkedProvisioningIdentity(input: {
  applicationType: "GUARDIAN" | "STUDENT" | "TEACHER";
  identityReviewStatus: "NOT_REQUIRED" | "REVIEW_REQUIRED" | "VERIFIED_NO_LINK" | "VERIFIED_LINKED";
  identityResolvedUserId: string | null;
  resolvedUserRole: "STUDENT" | "GUARDIAN" | "TEACHER" | "ADMIN" | "SUPERVISOR";
  resolvedStudentProfileId: string | null;
}):
  | { reuseStudentProfileId: string }
  | never {
  if (input.identityReviewStatus !== "VERIFIED_LINKED") {
    throw new Error("UNEXPECTED_LINKED_PROVISIONING_STATE");
  }
  if (input.applicationType !== "STUDENT") {
    throw new Error("IDENTITY_LINK_INVALID");
  }
  if (!input.identityResolvedUserId) {
    throw new Error("IDENTITY_LINK_MISSING");
  }
  if (input.resolvedUserRole !== "STUDENT" || !input.resolvedStudentProfileId) {
    throw new Error("IDENTITY_LINK_INVALID");
  }
  return { reuseStudentProfileId: input.resolvedStudentProfileId };
}
export function validateLinkedGuardianIdentity(input: {
  applicationType: "GUARDIAN" | "STUDENT" | "TEACHER";
  identityReviewStatus:
    | "NOT_REQUIRED"
    | "REVIEW_REQUIRED"
    | "VERIFIED_NO_LINK"
    | "VERIFIED_LINKED";
  identityResolvedUserId: string | null;
  resolvedUserRole: string;
  resolvedGuardianProfileId: string | null;
}): { reuseGuardianProfileId: string } {
  if (
    input.identityReviewStatus !== "VERIFIED_LINKED"
  ) {
    throw new Error("UNEXPECTED_LINKED_PROVISIONING_STATE");
  }

  if (input.applicationType !== "GUARDIAN") {
    throw new Error("IDENTITY_LINK_INVALID");
  }

  if (!input.identityResolvedUserId) {
    throw new Error("IDENTITY_LINK_MISSING");
  }

  if (
    input.resolvedUserRole !== "GUARDIAN" ||
    !input.resolvedGuardianProfileId
  ) {
    throw new Error("IDENTITY_LINK_INVALID");
  }

  return {
    reuseGuardianProfileId:
      input.resolvedGuardianProfileId,
  };
}