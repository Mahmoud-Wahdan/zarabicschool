export type MessagingSendResult = {
  ok: boolean;
  providerSessionId?: string;
  /** The gateway or session is not ready; nothing was sent. The job waits without using an attempt. */
  waitingForSession?: boolean;
  /** The send may have reached WhatsApp (timeout, 5xx, no id): never re-sent automatically. */
  uncertain?: boolean;
  /** The gateway reported an account ban/restriction: automatic sending pauses until an Admin resumes it. */
  restricted?: boolean;
  error?: string;
  /** Provider message id on success (WAHA message `id`) — used to match delivery webhooks. */
  providerMessageId?: string;
  /**
   * true = the failure may succeed later (rate limit). false/undefined = permanent
   * (bad number, auth) — retrying would only repeat the same failure.
   */
  transient?: boolean;
};

export type MessagingCredentials = {
  username: string;
  tempPassword: string;
  /** Academy display name from the database (never a hardcoded brand). */
  academyName?: string;
};

export type MessagingRecipient = {
  userId: string;
  phone: string | null;
  preferredLanguage?: string;
  displayName?: string;
  role?: "ADMIN" | "SUPERVISOR" | "TEACHER" | "STUDENT" | "GUARDIAN";
};
export type MessagingSendOptions = {
  /**
   * The notification job key. WAHA has no idempotency header: duplicates are prevented by
   * the queue (unique dedup key, atomic claim, unconfirmed sends never re-sent).
   */
  idempotencyKey?: string;
};

/** One read of the WhatsApp session, for gateway supervision. */
export type GatewayObservation =
  | { kind: "status"; status: string }
  | { kind: "missing" }
  | { kind: "unauthorized" }
  | { kind: "unreachable" }
  | { kind: "not_configured" };

export interface MessagingProvider {
  sendCredentials(
    recipient: MessagingRecipient,
    credentials: MessagingCredentials
  ): Promise<MessagingSendResult>;
  sendText(
    recipient: MessagingRecipient,
    message: string,
    options?: MessagingSendOptions,
  ): Promise<MessagingSendResult>;
  /** Gateway supervision (optional: the Jest fake provider has none, so the worker skips it there). */
  observeSession?(): Promise<GatewayObservation>;
  restartSession?(): Promise<boolean>;
}
