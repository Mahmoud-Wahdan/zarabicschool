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
