import type { Prisma } from "../../generated/prisma/client";

/**
 * Pre-session WhatsApp reminder lead time (owner directive 2026-12-06; supersedes the
 * D4 rule that sent it when the join window opened). Fixed at T−120 minutes for every
 * recipient. The Admin join window still controls only when joining is allowed; the
 * reminder text checks the actual window at send time before offering a join link.
 */
export const SESSION_REMINDER_LEAD_MINUTES = 120;

export async function enqueueSessionJobs(
  tx: Prisma.TransactionClient,
  academyId: string,
  sessionId: string,
  scheduledStart: Date,
  teacherUserId: string,
  studentUserIds: string[],
  guardianUserIds: string[],
) {
  const recipientUserIds = [...new Set([teacherUserId, ...studentUserIds, ...guardianUserIds])];
  const jobs = recipientUserIds.flatMap((recipientUserId) => [
    {
      academyId,
      sessionId,
      recipientUserId,
      kind: "SESSION_REMINDER",
      dedupKey: `SESSION_REMINDER:${sessionId}:${recipientUserId}`,
      scheduledFor: new Date(scheduledStart.getTime() - SESSION_REMINDER_LEAD_MINUTES * 60 * 1000),
    },
    {
      academyId,
      sessionId,
      recipientUserId,
      kind: "SESSION_START",
      dedupKey: `SESSION_START:${sessionId}:${recipientUserId}`,
      scheduledFor: scheduledStart,
    },
  ]);
  await tx.notificationJob.createMany({ data: jobs, skipDuplicates: true });
}

export async function enqueueSeriesPausedFlag(
  tx: Prisma.TransactionClient,
  academyId: string,
  seriesId: string,
  pendingWeekIndex: number,
) {
  const admins = await tx.user.findMany({
    where: { academyId, role: "ADMIN", isActive: true },
    select: { id: true },
  });
  await tx.notificationJob.createMany({
    data: admins.map((admin) => ({
      academyId,
      sessionId: null,
      recipientUserId: admin.id,
      kind: "SERIES_PAUSED",
      dedupKey: `SERIES_PAUSED:${seriesId}:${admin.id}:${pendingWeekIndex}`,
      scheduledFor: new Date(),
    })),
    skipDuplicates: true,
  });
}
