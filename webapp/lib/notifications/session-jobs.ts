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

/**
 * After a reschedule (owner directive 2026-12-06 §2/§5): a reminder or start notice that
 * was already SENT carried the old time and cannot be recalled, so each recipient who got
 * one AND is still on the session (teacher, roster students, their guardians) gets a new
 * one for the new time. Sent rows stay as history. Re-sent notices carry a versioned key
 * (`:v<new start ms>`); a still-pending one from an earlier reschedule is cancelled first,
 * so a second reschedule replaces it instead of adding a duplicate. Pending original jobs
 * are moved by the caller. A reminder whose lead time has already passed is due now.
 */
export async function regenerateSentSessionNotices(
  tx: Prisma.TransactionClient,
  input: { academyId: string; sessionId: string; newStart: Date; now: Date },
) {
  if (input.newStart.getTime() <= input.now.getTime()) return;
  const kinds = ["SESSION_REMINDER", "SESSION_START"];
  await tx.notificationJob.updateMany({
    where: { sessionId: input.sessionId, kind: { in: kinds }, status: "PENDING", dedupKey: { contains: ":v" } },
    data: { status: "CANCELLED", lastError: "Superseded by a later reschedule." },
  });
  const sent = await tx.notificationJob.findMany({
    where: { sessionId: input.sessionId, kind: { in: kinds }, status: "SENT" },
    distinct: ["recipientUserId", "kind"],
    select: { recipientUserId: true, kind: true },
  });
  if (!sent.length) return;
  const session = await tx.session.findUnique({
    where: { id: input.sessionId },
    select: {
      teacher: { select: { userId: true } },
      students: { select: { student: { select: { userId: true, guardian: { select: { userId: true } } } } } },
    },
  });
  if (!session) return;
  const current = new Set([
    session.teacher.userId,
    ...session.students.flatMap(({ student }) => [student.userId, ...(student.guardian ? [student.guardian.userId] : [])]),
  ]);
  const recipients = sent.filter((job) => current.has(job.recipientUserId));
  if (!recipients.length) return;
  const reminderAt = new Date(Math.max(input.newStart.getTime() - SESSION_REMINDER_LEAD_MINUTES * 60 * 1000, input.now.getTime()));
  await tx.notificationJob.createMany({
    data: recipients.map((job) => ({
      academyId: input.academyId,
      sessionId: input.sessionId,
      recipientUserId: job.recipientUserId,
      kind: job.kind,
      dedupKey: `${job.kind}:${input.sessionId}:${job.recipientUserId}:v${input.newStart.getTime()}`,
      scheduledFor: job.kind === "SESSION_REMINDER" ? reminderAt : input.newStart,
    })),
    skipDuplicates: true,
  });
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
