import type { Prisma } from "../../generated/prisma/client";

/**
 * Protected makeup entitlement (Batch 5 E2, owner 2026-12-08 night). After a student or teacher absence the
 * lesson stays RESERVED on its session: a reservation already holds exactly one unit of its package, so the
 * existing "free = balance − RESERVED" rule keeps every other booking and series from using it, and the
 * monthly expiry pass never expires a reserved unit. No new status or table is needed.
 *
 * Moving the hold to a makeup releases the source row and reserves the makeup row on the SAME package in the
 * caller's transaction, so the held count never drops in between. A completed makeup consumes it once
 * through the normal settlement; nothing here deducts.
 */
type Db = Pick<Prisma.TransactionClient, "sessionReservation">;

export type HeldEntitlement = { reservationId: string; subscriptionId: string };

/** The entitlement held on a session for a student, if any. */
export async function heldEntitlement(db: Db, sessionId: string, studentId: string): Promise<HeldEntitlement | null> {
  const row = await db.sessionReservation.findUnique({
    where: { sessionId_studentId: { sessionId, studentId } },
    select: { id: true, status: true, subscriptionId: true },
  });
  return row?.status === "RESERVED" ? { reservationId: row.id, subscriptionId: row.subscriptionId } : null;
}

/** Hold one unit of `subscriptionId` on (session, student): reuses the row the session already has. */
export async function holdOn(db: Db, input: { academyId: string; sessionId: string; studentId: string; subscriptionId: string }) {
  const existing = await db.sessionReservation.findUnique({
    where: { sessionId_studentId: { sessionId: input.sessionId, studentId: input.studentId } },
    select: { id: true, status: true },
  });
  if (existing?.status === "RESERVED") return existing.id;
  if (existing) {
    await db.sessionReservation.update({
      where: { id: existing.id },
      data: { status: "RESERVED", releasedAt: null, subscriptionId: input.subscriptionId },
    });
    return existing.id;
  }
  const created = await db.sessionReservation.create({
    data: { academyId: input.academyId, sessionId: input.sessionId, studentId: input.studentId, subscriptionId: input.subscriptionId },
    select: { id: true },
  });
  return created.id;
}

/** Move the held entitlement from one session to another (same package). Returns it, or null when none is held. */
export async function transferHold(
  db: Db,
  input: { academyId: string; fromSessionId: string; toSessionId: string; studentId: string; now?: Date },
): Promise<HeldEntitlement | null> {
  const held = await heldEntitlement(db, input.fromSessionId, input.studentId);
  if (!held) return null;
  // Conditional on RESERVED: a concurrent transfer of the same hold moves it at most once.
  const released = await db.sessionReservation.updateMany({
    where: { id: held.reservationId, status: "RESERVED" },
    data: { status: "RELEASED", releasedAt: input.now ?? new Date() },
  });
  if (released.count !== 1) return null;
  const reservationId = await holdOn(db, {
    academyId: input.academyId,
    sessionId: input.toSessionId,
    studentId: input.studentId,
    subscriptionId: held.subscriptionId,
  });
  return { reservationId, subscriptionId: held.subscriptionId };
}
