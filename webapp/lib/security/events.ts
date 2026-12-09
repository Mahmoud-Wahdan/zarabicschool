import "server-only";

import type { UserSecurityAction } from "../../generated/prisma/client";
import { logEvent } from "../observability/logger";
import { prisma } from "../prisma";

/**
 * Security event log (Batch 5 B5-18, owner Q13). Records who did what to whom and when — never a password,
 * token, cookie, amount or field value. Best effort: a logging failure is reported to the server log and
 * never blocks or changes the operation it describes.
 */
export async function recordSecurityEvent(input: { academyId: string; userId: string; actorId: string; action: UserSecurityAction }): Promise<void> {
  try {
    await prisma.userSecurityEvent.create({
      data: { academyId: input.academyId, targetUserId: input.userId, actorUserId: input.actorId, action: input.action },
    });
  } catch (cause) {
    logEvent({ level: "ERROR", event: "security.event.failed", workflowStage: input.action.toLowerCase(), cause });
  }
}
