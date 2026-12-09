import type { Prisma } from "../../generated/prisma/client";

/**
 * Low-credit notice (Batch 5 B5-09, owner Q8). Once per episode, when a student's AVAILABLE BOOKABLE lessons
 * (ledger balance minus reserved lessons, on ACTIVE packages valid now) fall to LOW_CREDIT_THRESHOLD or
 * fewer, the payer is notified: the guardian, or the self-paying adult student. The episode re-arms when a
 * top-up raises them above the threshold. Held makeup entitlements are reserved, so they never count as
 * bookable. Tenant-scoped; one notice per episode by `students.low_credit_notified_at` and a dedup key.
 *
 * Dependency-free (no server-only import) because it runs inside the shared booking helper.
 */
export const LOW_CREDIT_THRESHOLD = 2;
export const LOW_CREDIT_KIND = "LOW_CREDIT";

type Db = Pick<Prisma.TransactionClient, "subscription" | "student" | "notificationJob">;

export async function availableBookableLessons(db: Db, academyId: string, studentId: string, now: Date): Promise<number> {
  const subscriptions = await db.subscription.findMany({
    where: {
      academyId,
      studentId,
      status: "ACTIVE",
      OR: [{ packageType: "PAY_PER_SESSION" }, { periodStartsAt: { lte: now }, periodEndsAt: { gt: now } }],
    },
    select: {
      ledgerEntries: { select: { sessionsDelta: true } },
      reservations: { where: { status: "RESERVED" }, select: { id: true } },
    },
  });
  return subscriptions.reduce(
    (total, item) => total + Math.max(item.ledgerEntries.reduce((sum, row) => sum + row.sessionsDelta, 0) - item.reservations.length, 0),
    0,
  );
}

/** Re-evaluate the student's episode after a change to bookable lessons; queues at most one notice per episode. */
export async function refreshLowCreditState(db: Db, academyId: string, studentId: string, now = new Date()): Promise<void> {
  const student = await db.student.findFirst({
    where: { id: studentId, academyId },
    select: {
      lowCreditNotifiedAt: true,
      isAdult: true,
      userId: true,
      user: { select: { isActive: true } },
      guardian: { select: { userId: true, user: { select: { isActive: true } } } },
      _count: { select: { subscriptions: true } },
    },
  });
  // A student who never bought a package is not "running low"; nothing to notify.
  if (!student || student._count.subscriptions === 0) return;
  const available = await availableBookableLessons(db, academyId, studentId, now);
  if (available > LOW_CREDIT_THRESHOLD) {
    if (student.lowCreditNotifiedAt) await db.student.update({ where: { id: studentId }, data: { lowCreditNotifiedAt: null } });
    return;
  }
  if (student.lowCreditNotifiedAt) return;
  // Conditional claim: two concurrent bookings cannot both open the episode.
  const claimed = await db.student.updateMany({ where: { id: studentId, lowCreditNotifiedAt: null }, data: { lowCreditNotifiedAt: now } });
  if (claimed.count !== 1) return;
  const payer = student.guardian
    ? student.guardian.user.isActive ? { userId: student.guardian.userId, path: "/guardian/invoices" } : null
    : student.isAdult && student.user.isActive ? { userId: student.userId, path: "/student/invoices" } : null;
  if (!payer) return;
  await db.notificationJob.createMany({
    data: [{
      academyId,
      sessionId: null,
      recipientUserId: payer.userId,
      kind: LOW_CREDIT_KIND,
      dedupKey: `${LOW_CREDIT_KIND}:${studentId}:${now.getTime()}`,
      scheduledFor: now,
      payload: { studentId, available, path: payer.path },
    }],
    skipDuplicates: true,
  });
}
