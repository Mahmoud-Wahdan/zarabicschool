import type { Prisma } from "../../generated/prisma/client";
import {
  enqueueTrialNotification,
} from "../notifications/trial-jobs";
export async function isPersistedTrialSessionStudent(
  tx: Prisma.TransactionClient,
  sessionId: string,
  sessionStudentId?: string,
  studentId?: string,
): Promise<boolean> {
  if (!sessionStudentId && !studentId) return false;
  const found = await tx.trialSession.findFirst({
    where: {
      status: { in: ["SCHEDULED", "REVIEW_REQUIRED"] },
      sessionStudent: {
        sessionId,
        ...(studentId ? { studentId } : {}),
        ...(sessionStudentId ? { id: sessionStudentId } : {}),
      },
    },
    select: { id: true },
  });
  return found !== null;
}

export async function completeTrialOccurrence(
  tx: Prisma.TransactionClient,
  input: { reportId: string; reviewerId: string; sessionId: string; studentId: string; attendanceOutcome: "ATTENDED" | "STUDENT_ABSENT" },
) {
  const trial = await tx.trialSession.findFirst({
    where: {
      sessionStudent: { sessionId: input.sessionId, studentId: input.studentId },
      status: { in: ["SCHEDULED", "REVIEW_REQUIRED"] },
    },
    select: { id: true, entitlementId: true },
  });
  if (!trial) return false;

  await tx.trialSession.update({
    where: { id: trial.id },
    data: {
      status: input.attendanceOutcome === "ATTENDED" ? "COMPLETED" : "REVIEW_REQUIRED",
      ...(input.attendanceOutcome === "ATTENDED" ? { completedAt: new Date() } : {}),
    },
  });
  await tx.trialEntitlement.update({
    where: { id: trial.entitlementId },
    data: { status: input.attendanceOutcome === "ATTENDED" ? "COMPLETED" : "REVIEW_REQUIRED" },
  });
  await tx.trialEvent.create({
    data: {
      entitlementId: trial.entitlementId,
      actorUserId: input.reviewerId,
      eventType: "REPORT_APPROVED",
      trialSessionId: trial.id,
      reason: input.attendanceOutcome,
    },
  });
  if (input.attendanceOutcome === "ATTENDED") {
  const student = await tx.student.findFirst({
    where: {
      id: input.studentId,
      trialEntitlements: {
        some: {
          id: trial.entitlementId,
        },
      },
    },
    select: {
      academyId: true,
      userId: true,
      guardian: {
        select: {
          userId: true,
        },
      },
    },
  });

  if (student) {
    const recipientUserIds = [
      student.userId,
      ...(student.guardian
        ? [student.guardian.userId]
        : []),
    ];

    await enqueueTrialNotification(tx, {
      academyId: student.academyId,
      kind: "TRIAL_COMPLETED",
      recipientUserIds,
      referenceId: trial.id,
      sessionId: input.sessionId,
    });
  }
}
  return true;
}
