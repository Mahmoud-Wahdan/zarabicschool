import "server-only";

import type { Prisma } from "../../generated/prisma/client";
import { decideGroupPay, getGroupPayrollPolicy, proportionalAmountMinor } from "../payroll/group-policy";

import { SettlementError, creditAmountMinor, getRateForSession } from "../payroll/rates";

/**
 * The ONE settlement (Phase 6 replaces the Phase 5 no-op; same signature, same
 * transaction). Called from the report-approval route inside its approval
 * transaction — every write here commits or rolls back with the approval:
 *
 * ATTENDED:
 *  1. consume the (session, student) reservation;
 *  2. one SubscriptionLedger SESSION_DEDUCTION (−1) — P2002 means already done;
 *  3. negative post-deduction balance → ADMIN-only flag notification (deduped);
 *  4. one PayrollLedger SESSION_CREDIT = scheduled minutes × effective rate
 *     (half-up, integer minor units) — the partial unique index guarantees once
 *     per session; a missing rate fails the whole settlement (NO_TEACHER_RATE);
 *  5. Reports.settled_at + archived_at.
 *
 * STUDENT_ABSENT: release the reservation, zero financial entries, the report is
 * still settled+archived (the session happened; the student did not attend).
 * Missed/cancelled sessions are refused here (409 SESSION_NOT_SETTLEABLE, A2): the
 * submit-time gate alone misses a session cancelled AFTER its report was submitted.
 *
 * Replay safety: the approval route claims the SUBMITTED row conditionally first,
 * so exactly one caller reaches here; the unique indexes are the idempotency
 * backstop for a retried transaction.
 */
/** Admin-only flag job, one per active Admin (the dedup key includes the Admin, so every Admin gets it). */
export async function enqueueAdminFlag(
  tx: Prisma.TransactionClient,
  academyId: string,
  kind:
    | "BALANCE_NEGATIVE"
    | "SETTLED_WITHOUT_SUBSCRIPTION"
    | "SETTLED_OUTSIDE_PACKAGE_PERIOD"
    | "ATTENDANCE_RESOLVED"
    | "ATTENDANCE_RESOLUTION_MISMATCH"
    | "GROUP_PARTIAL_ATTENDANCE"
    | "PAYROLL_RECONCILIATION_REQUIRED",
  dedupBase: string,
  payload?: Prisma.InputJsonValue,
) {
  const admins = await tx.user.findMany({ where: { academyId, role: "ADMIN", isActive: true }, select: { id: true } });
  if (!admins.length) return;
  await tx.notificationJob.createMany({
    data: admins.map((admin) => ({
      academyId,
      sessionId: null,
      recipientUserId: admin.id,
      kind,
      dedupKey: `${dedupBase}:${admin.id}`,
      scheduledFor: new Date(),
      ...(payload ? { payload } : {}),
    })),
    skipDuplicates: true,
  });
}

/** P8 fallback when the attended student has no reservation: reserveCredit's order. */
export async function fallbackSubscriptionId(
  tx: Prisma.TransactionClient,
  report: { academyId: string; studentId: string },
  sessionDate: Date,
): Promise<{ id: string; outsidePeriod: boolean } | null> {
  const subscriptions = await tx.subscription.findMany({
    where: {
      academyId: report.academyId,
      studentId: report.studentId,
      status: "ACTIVE",
      OR: [
        { packageType: "PAY_PER_SESSION" },
        { periodStartsAt: { lte: sessionDate }, periodEndsAt: { gt: sessionDate } },
      ],
    },
    orderBy: [{ periodEndsAt: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      ledgerEntries: { select: { sessionsDelta: true } },
      reservations: { where: { status: "RESERVED" }, select: { id: true } },
    },
  });
  // Same "free credit" rule as reserveCredit: balance minus credits held by other bookings.
  const withCredit = subscriptions.find(
    (item) => item.ledgerEntries.reduce((sum, entry) => sum + entry.sessionsDelta, 0) - item.reservations.length > 0,
  );
  if (withCredit ?? subscriptions[0]) return { id: (withCredit ?? subscriptions[0]).id, outsidePeriod: false };
  // CONFIRMED (owner, 2026-10-26 — INT-EXP-08 option a; CONTEXT §7 "settle anyway and
  // flag Admin"): no ACTIVE package covers the session date (e.g. a late settlement
  // after the period ended while the package is still ACTIVE) → deduct from the
  // student's ACTIVE package anyway, earliest-expiring first, even into the
  // negative; the caller raises BALANCE_NEGATIVE. Only a student with NO ACTIVE
  // package at all is "settled without subscription" (P8). I-2 (2026-10-27): this
  // out-of-period fallback always flags the Admin, even when the balance stays ≥ 0.
  const anyActive = await tx.subscription.findFirst({
    where: { academyId: report.academyId, studentId: report.studentId, status: "ACTIVE" },
    orderBy: [{ periodEndsAt: "asc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  return anyActive ? { id: anyActive.id, outsidePeriod: true } : null;
}

export async function settleApprovedReport(
  tx: Prisma.TransactionClient,
  report: {
    id: string;
    academyId: string;
    sessionId: string;
    studentId: string;
    teacherId: string;
    attendanceOutcome: "ATTENDED" | "STUDENT_ABSENT";
  },
): Promise<void> {
  // A2 (owner, 2026-10-26): a CANCELLED or MISSED session ("did not take place",
  // CONTEXT §7) is never settled. The session row is share-locked first, so a
  // concurrent cancellation either commits before this read (and is refused here) or
  // waits for this transaction — no check-then-act gap. The thrown error rolls back
  // the approval claim and the attendance write in the caller's transaction.
  await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${report.sessionId}::uuid FOR SHARE`;
  const session = await tx.session.findUnique({
    where: { id: report.sessionId },
    select: { id: true, scheduledStart: true, durationMinutes: true, teacherId: true, status: true, sessionType: true },
  });
  if (!session) {
    throw new SettlementError("SESSION_NOT_FOUND", "The reported session no longer exists.", 409);
  }
  if (session.status === "CANCELLED" || session.status === "MISSED") {
    throw new SettlementError(
      "SESSION_NOT_SETTLEABLE",
      `The session is ${session.status}; its report cannot be approved. The Admin may reject it instead.`,
      409,
    );
  }

  // S-01 / D36b: after a manual attendance resolution the student side is already
  // settled (deduction or release) — approval writes ONLY the teacher side, never a
  // second deduction. A disagreeing report changes nothing automatically: Admin flag.
  const resolution = await tx.attendanceResolution.findUnique({
    where: { sessionId_studentId: { sessionId: report.sessionId, studentId: report.studentId } },
    select: { id: true, outcome: true },
  });
  if (resolution && resolution.outcome !== report.attendanceOutcome) {
    await enqueueAdminFlag(tx, report.academyId, "ATTENDANCE_RESOLUTION_MISMATCH", `ATTENDANCE_RESOLUTION_MISMATCH:${report.id}`, {
      reportId: report.id,
      resolutionId: resolution.id,
    });
  }

  const persistedTrial = await tx.trialSession.findFirst({
    where: {
      sessionStudent: { sessionId: report.sessionId, studentId: report.studentId },
      status: { in: ["SCHEDULED", "REVIEW_REQUIRED"] },
    },
    select: { id: true },
  });

  const reservation = resolution
    ? null
    : persistedTrial
      ? null
      : await tx.sessionReservation.findUnique({
        where: { sessionId_studentId: { sessionId: report.sessionId, studentId: report.studentId } },
        select: { id: true, status: true, subscriptionId: true },
      });

  if (report.attendanceOutcome === "ATTENDED") {
    // 1. Consume the reservation (idempotent on replay: CONSUMED stays CONSUMED).
    if (reservation && reservation.status === "RESERVED") {
      await tx.sessionReservation.update({
        where: { id: reservation.id },
        data: { status: "CONSUMED" },
      });
    }

    // 2. Deduction — the reservation's subscription; without a reservation (P8), the
    // SAME order the booking uses (reserveCredit): subscriptions valid on the session
    // date, earliest-expiring first, preferring one with credit left.
    // A RELEASED reservation no longer holds credit, so it does not pick the package.
    const heldSubscriptionId = reservation && reservation.status !== "RELEASED" ? reservation.subscriptionId : null;
    // A manual resolution already settled the student side: skip steps 2–3 entirely.
    const fallback = heldSubscriptionId || resolution || persistedTrial ? null : await fallbackSubscriptionId(tx, report, session.scheduledStart);
    const subscriptionId = resolution || persistedTrial ? null : heldSubscriptionId ?? fallback?.id ?? null;
    if (fallback?.outsidePeriod) {
      await enqueueAdminFlag(tx, report.academyId, "SETTLED_OUTSIDE_PACKAGE_PERIOD", `SETTLED_OUTSIDE_PACKAGE_PERIOD:${report.id}`, { reportId: report.id });
    }
    if (!subscriptionId && !resolution && !persistedTrial) {
      // P8: nothing to deduct from — the teacher side still settles (the session
      // happened); the Admin decides what to do with the student side.
      await enqueueAdminFlag(tx, report.academyId, "SETTLED_WITHOUT_SUBSCRIPTION", `SETTLED_WITHOUT_SUBSCRIPTION:${report.id}`, { reportId: report.id });
    }
    if (subscriptionId) {
      const existingDeduction = await tx.subscriptionLedger.findFirst({
        where: { sessionId: report.sessionId, reportId: report.id, entryType: "SESSION_DEDUCTION" },
        select: { id: true },
      });
      if (!existingDeduction) {
        await tx.subscriptionLedger.create({
          data: {
            academyId: report.academyId,
            subscriptionId,
            sessionId: report.sessionId,
            reportId: report.id,
            entryType: "SESSION_DEDUCTION",
            sessionsDelta: -1,
          },
        });
        // 3. Negative balance → ADMIN review flag (Supervisor never sees money).
        const total = await tx.subscriptionLedger.aggregate({
          where: { subscriptionId },
          _sum: { sessionsDelta: true },
        });
        if ((total._sum.sessionsDelta ?? 0) < 0) {
          await enqueueAdminFlag(tx, report.academyId, "BALANCE_NEGATIVE", `BALANCE_NEGATIVE:${subscriptionId}`);
        }
      }
    }

    // 4. Teacher side. A private session pays once on its attended report. A group session waits for its
    // last roster approval (Batch 5 A6): see settleGroupTeacherSide below.
    if (session.sessionType !== "GROUP") {
      await creditTeacherForSession(tx, { academyId: report.academyId, sessionId: report.sessionId, reportId: report.id, session });
    }
  }
  // STUDENT_ABSENT: no deduction and no teacher pay (Batch 5 A1). The reservation is deliberately left
  // RESERVED (E2, supersedes the CONTEXT §7 release): it is the student's protected makeup entitlement and
  // moves to the makeup through lib/credits/makeup-hold.ts; the makeup's own approved report consumes it.
  if (session.sessionType === "GROUP") {
    await settleGroupTeacherSide(tx, { academyId: report.academyId, sessionId: report.sessionId, reportId: report.id });
  }

  // 5. Settlement markers — archival happens exactly here, never on approval alone.
  await tx.report.update({
    where: { id: report.id },
    data: { settledAt: new Date(), archivedAt: new Date() },
    select: { id: true },
  });
}

/**
 * One SESSION_CREDIT for a session, from the effective-dated rate at the session start. Used by the
 * approval settlement and by attendance corrections (Batch 5 A9: extra pay is posted now and therefore
 * lands in the next payroll; paid history is never touched). Idempotent: P9 ON CONFLICT DO NOTHING
 * against payroll_ledger_one_session_credit_key, so a concurrent or repeated call never pays twice and
 * never aborts the transaction. Returns whether this call created the credit.
 */
export async function creditTeacherForSession(
  tx: Prisma.TransactionClient,
  input: {
    academyId: string;
    sessionId: string;
    reportId: string;
    /** The session when the caller already loaded it (saves a read). */
    session?: { scheduledStart: Date; durationMinutes: number; teacherId: string };
    /** Batch 5 D5 PROPORTIONAL group policy: pay attended/total of the full credit. */
    share?: { attended: number; total: number };
  },
): Promise<boolean> {
  const session = input.session ?? await tx.session.findUniqueOrThrow({
    where: { id: input.sessionId },
    select: { scheduledStart: true, durationMinutes: true, teacherId: true },
  });
  const rate = await getRateForSession(tx, input.academyId, session.teacherId, session.scheduledStart);
  const fullAmountMinor = creditAmountMinor(session.durationMinutes, rate.hourlyRateMinor);
  const amountMinor = input.share ? proportionalAmountMinor(fullAmountMinor, input.share.attended, input.share.total) : fullAmountMinor;
  // A share that rounds to nothing cannot be a SESSION_CREDIT (amount > 0 CHECK); the caller sends it to the Admin.
  if (amountMinor <= 0) return false;
  const created = await tx.payrollLedger.createMany({
    data: [{
      academyId: input.academyId,
      teacherId: session.teacherId,
      sessionId: input.sessionId,
      reportId: input.reportId,
      teacherRateId: rate.teacherRateId,
      academyDefaultTeacherRateId: rate.academyDefaultTeacherRateId,
      rateSource: rate.source,
      entryType: "SESSION_CREDIT",
      amountMinor,
      currency: rate.currency,
      minutesCredited: session.durationMinutes,
      hourlyRateSnapshotMinor: rate.hourlyRateMinor,
    }],
    skipDuplicates: true,
  });
  return created.count > 0;
}

export type GroupAttendanceSummary = { complete: boolean; attended: number; total: number };

/** Whether every roster report of a group session is approved, and how many students attended. */
export async function groupAttendanceSummary(tx: Prisma.TransactionClient, sessionId: string): Promise<GroupAttendanceSummary> {
  const [roster, approved] = await Promise.all([
    tx.sessionStudent.findMany({ where: { sessionId }, select: { studentId: true, attendanceStatus: true } }),
    tx.report.findMany({
      where: { sessionId, reportType: "SESSION_COMPLETION_REPORT", status: { in: ["APPROVED", "ARCHIVED", "REOPENED"] } },
      select: { studentId: true },
    }),
  ]);
  const approvedIds = new Set(approved.map((row) => row.studentId));
  return {
    complete: roster.length > 0 && roster.every((entry) => approvedIds.has(entry.studentId)),
    attended: roster.filter((entry) => entry.attendanceStatus === "ATTENDED").length,
    total: roster.length,
  };
}

/**
 * Group teacher pay, decided once every roster report is approved, by the academy's group payroll policy
 * (Batch 5 D5, lib/payroll/group-policy.ts; default ALL_ATTENDED = the A6 rule: everyone attended → the one
 * automatic session credit; otherwise the Admin sets the compensation manually through the
 * GROUP_PARTIAL_ATTENDANCE item and the existing manual payroll entry). Nobody attended: no pay (A1). The
 * policy is read here, inside the transaction, so a later change never touches an existing credit. The flag
 * goes to Admins only (enqueueAdminFlag), never to a Supervisor.
 */
export async function settleGroupTeacherSide(
  tx: Prisma.TransactionClient,
  input: { academyId: string; sessionId: string; reportId: string },
): Promise<void> {
  // Approvals only share-lock the session, so two concurrent "last" approvals could each still see the
  // other's report as SUBMITTED and neither would decide. This per-session transaction lock serializes the
  // decision; under READ COMMITTED the waiter's next reads see the first approval once it commits.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`group-pay:${input.sessionId}`}))`;
  const summary = await groupAttendanceSummary(tx, input.sessionId);
  const policy = await getGroupPayrollPolicy(tx, input.academyId);
  const decision = decideGroupPay(policy, summary);
  if (decision.kind === "NONE") return;
  if (decision.kind === "FULL") {
    await creditTeacherForSession(tx, input);
    return;
  }
  if (decision.kind === "PROPORTIONAL" && (await creditTeacherForSession(tx, { ...input, share: decision }))) return;
  const credited = await tx.payrollLedger.count({ where: { sessionId: input.sessionId, entryType: "SESSION_CREDIT" } });
  if (credited === 0) {
    await enqueueAdminFlag(tx, input.academyId, "GROUP_PARTIAL_ATTENDANCE", `GROUP_PARTIAL_ATTENDANCE:${input.sessionId}`, {
      sessionId: input.sessionId,
      policy,
      attended: summary.attended,
      total: summary.total,
    });
  }
}
