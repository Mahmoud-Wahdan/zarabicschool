import type { Prisma } from "../../generated/prisma/client";

export type TrialNotificationKind =
  | "TRIAL_REQUESTED"
  | "TRIAL_REQUEST_RECEIVED"
  | "TRIAL_SCHEDULED"
  | "TRIAL_DECLINED"
  | "TRIAL_COMPLETED"
  | "TRIAL_CONVERSION_INVITATION";

type TrialNotificationInput = {
  academyId: string;
  kind: TrialNotificationKind;
  recipientUserIds: string[];
  referenceId: string;
  sessionId?: string | null;
};

export async function enqueueTrialNotification(
  tx: Prisma.TransactionClient,
  input: TrialNotificationInput,
) {
  const ids = [...new Set(input.recipientUserIds)];

  if (!ids.length) return;

  const recipients = await tx.user.findMany({
    where: {
      id: { in: ids },
      academyId: input.academyId,
      isActive: true,
    },
    select: {
      id: true,
    },
  });

  if (!recipients.length) return;

  await tx.notificationJob.createMany({
    data: recipients.map((recipient) => ({
      academyId: input.academyId,
      recipientUserId: recipient.id,
      sessionId: input.sessionId ?? null,
      kind: input.kind,
      dedupKey:
        `${input.kind}:${input.referenceId}:${recipient.id}`,
      scheduledFor: new Date(),
      status: "PENDING",
    })),
    skipDuplicates: true,
  });
}