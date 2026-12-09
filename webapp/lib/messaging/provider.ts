import "server-only";

import { wahaProvider } from "./waha-provider";
import type { MessagingProvider } from "./types";

/**
 * WAHA (GOWS engine) is the only production messaging provider (Batch 6, 2026-12-09).
 * Outside production, MESSAGING_PROVIDER=console selects the local console provider
 * (owner-approved, 2026-10-26/27); a production start with console/fake configured
 * fails earlier (lib/config/messaging-mode.ts). "fake" exists only inside the Jest
 * suite. Callers never import a concrete provider.
 *
 * A missing WAHA_* configuration never throws and never rolls anything back: the
 * adapter answers "waiting" — worker jobs stay PENDING, and a direct send records a
 * redacted FAILED notification_jobs row (no message content is ever stored).
 */
export function getMessagingProvider(): MessagingProvider {
  return wahaProvider;
}
