import "server-only";

import { prisma } from "../prisma";

/** How far back the Admin sees failed WhatsApp jobs (dashboard count and the WhatsApp page list). */
export const WHATSAPP_FAILURE_LOOKBACK_DAYS = 7;

export function whatsAppFailureSince(now: Date): Date {
  return new Date(now.getTime() - WHATSAPP_FAILURE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * ADMIN only: recent FAILED notification jobs with the recipient and the provider error,
 * so the Admin can fix the cause (usually a phone number). Never the payload or text.
 */
export function getRecentWhatsAppFailures(academyId: string, now: Date) {
  return prisma.notificationJob.findMany({
    where: { academyId, status: "FAILED", scheduledFor: { gte: whatsAppFailureSince(now) } },
    orderBy: { scheduledFor: "desc" },
    take: 50,
    select: {
      id: true,
      kind: true,
      scheduledFor: true,
      attempts: true,
      lastError: true,
      recipientUser: { select: { id: true, displayName: true, role: true, phone: true } },
    },
  });
}
