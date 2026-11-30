import "server-only";

import type { Prisma } from "../../generated/prisma/client";

/**
 * The teacher credit amount for a session: scheduled duration × the effective-dated
 * hourly rate, proportional by the minute, rounded HALF-UP to the minor unit
 * (owner decisions, CONTEXT §7.9).
 *
 * `hourlyRateMinor` is per HOUR; the per-minute rate is `hourlyRateMinor / 60`.
 * To keep the arithmetic in integers: (minutes × rate + 30) / 60 floored == half-up
 * for positive values. No floating point anywhere.
 */
export function creditAmountMinor(minutes: number, hourlyRateMinor: number): number {
  return Math.floor((minutes * hourlyRateMinor + 30) / 60);
}

export type EffectiveTeacherRate = {
  id: string;
  hourlyRateMinor: number;
  currency: string;
  source: "TEACHER_CUSTOM" | "ACADEMY_DEFAULT";
  teacherRateId: string | null;
  academyDefaultTeacherRateId: string | null;
};

/**
 * Resolves rates for multiple scheduled starts with one policy-history read and,
 * when needed, one academy-default-history read. A null result means no rate is
 * applicable for that start; settlement callers must turn it into an explicit error.
 */
export async function getRatesForSessions(
  tx: Pick<Prisma.TransactionClient, "teacherRatePolicyEvent" | "academyTeacherRate">,
  academyId: string,
  teacherId: string,
  scheduledStarts: readonly Date[],
): Promise<(EffectiveTeacherRate | null)[]> {
  if (scheduledStarts.length === 0) return [];
  const latestScheduledStart = new Date(Math.max(...scheduledStarts.map((start) => start.getTime())));
  const policies = await tx.teacherRatePolicyEvent.findMany({
    where: { academyId, teacherId, effectiveFrom: { lte: latestScheduledStart } },
    orderBy: { effectiveFrom: "desc" },
    select: {
      effectiveFrom: true,
      policyType: true,
      teacherRate: { select: { id: true, hourlyRateMinor: true, currency: true } },
    },
  });
  const needsDefault = scheduledStarts.some((start) => {
    const policy = policies.find((candidate) => candidate.effectiveFrom <= start);
    return policy?.policyType !== "CUSTOM";
  });
  const defaults = needsDefault
    ? await tx.academyTeacherRate.findMany({
        where: { academyId, effectiveFrom: { lte: latestScheduledStart } },
        orderBy: { effectiveFrom: "desc" },
        select: { id: true, hourlyRateMinor: true, currency: true, effectiveFrom: true },
      })
    : [];

  return scheduledStarts.map((start) => {
    const policy = policies.find((candidate) => candidate.effectiveFrom <= start);
    if (policy?.policyType === "CUSTOM") {
      if (!policy.teacherRate) {
        throw new SettlementError(
          "INVALID_TEACHER_RATE_POLICY",
          "The configured custom rate is unavailable. Ask the Admin to review the teacher's rate settings.",
          409,
        );
      }
      return {
        ...policy.teacherRate,
        source: "TEACHER_CUSTOM",
        teacherRateId: policy.teacherRate.id,
        academyDefaultTeacherRateId: null,
      };
    }

    const academyRate = defaults.find((candidate) => candidate.effectiveFrom <= start);
    return academyRate
      ? {
          id: academyRate.id,
          hourlyRateMinor: academyRate.hourlyRateMinor,
          currency: academyRate.currency,
          source: "ACADEMY_DEFAULT" as const,
          teacherRateId: null,
          academyDefaultTeacherRateId: academyRate.id,
        }
      : null;
  });
}

export type PendingEarningSession = {
  sessionId: string;
  durationMinutes: number;
  scheduledStart: Date;
};

export function getUncreditedPendingSessions(
  reports: readonly PendingEarningSession[],
  creditedSessionIds: ReadonlySet<string>,
): PendingEarningSession[] {
  const sessions = new Map<string, PendingEarningSession>();
  for (const report of reports) {
    if (creditedSessionIds.has(report.sessionId) || sessions.has(report.sessionId)) continue;
    sessions.set(report.sessionId, report);
  }
  return [...sessions.values()];
}

export function estimatePendingEarnings(
  sessions: readonly { durationMinutes: number }[],
  rates: readonly (EffectiveTeacherRate | null)[],
): { byCurrency: Map<string, number>; unavailableCount: number } {
  if (sessions.length !== rates.length) {
    throw new Error("Pending session and rate counts do not match.");
  }
  const byCurrency = new Map<string, number>();
  let unavailableCount = 0;
  sessions.forEach((session, index) => {
    const rate = rates[index];
    if (!rate) {
      unavailableCount += 1;
      return;
    }
    const amount = creditAmountMinor(session.durationMinutes, rate.hourlyRateMinor);
    byCurrency.set(rate.currency, (byCurrency.get(rate.currency) ?? 0) + amount);
  });
  return { byCurrency, unavailableCount };
}

/**
 * Resolves the latest teacher policy at the session's scheduled start. Missing
 * rates fail explicitly rather than inventing compensation.
 */
export async function getRateForSession(
  tx: Prisma.TransactionClient,
  academyId: string,
  teacherId: string,
  scheduledStart: Date,
): Promise<EffectiveTeacherRate> {
  const [rate] = await getRatesForSessions(tx, academyId, teacherId, [scheduledStart]);
  if (!rate) {
    throw new SettlementError(
      "NO_TEACHER_RATE",
      "No hourly rate is configured for this teacher at the session's start time. Ask the Admin to configure the academy default rate, then approve the report again.",
      409,
    );
  }
  return rate;
}

export function getCurrentRateForTeacher(
  tx: Prisma.TransactionClient,
  academyId: string,
  teacherId: string,
  at: Date,
): Promise<EffectiveTeacherRate> {
  return getRateForSession(tx, academyId, teacherId, at);
}

export async function createCustomTeacherRate(
  tx: Prisma.TransactionClient,
  input: {
    academyId: string;
    teacherId: string;
    hourlyRateMinor: number;
    currency: "EGP" | "USD";
    effectiveFrom: Date;
    createdById: string;
  },
) {
  const rate = await tx.teacherRate.create({
    data: {
      academyId: input.academyId,
      teacherId: input.teacherId,
      hourlyRateMinor: input.hourlyRateMinor,
      currency: input.currency,
      effectiveFrom: input.effectiveFrom,
      createdById: input.createdById,
    },
    select: { id: true, hourlyRateMinor: true, currency: true, effectiveFrom: true },
  });
  await tx.teacherRatePolicyEvent.create({
    data: {
      academyId: input.academyId,
      teacherId: input.teacherId,
      effectiveFrom: input.effectiveFrom,
      policyType: "CUSTOM",
      teacherRateId: rate.id,
      createdById: input.createdById,
    },
    select: { id: true },
  });
  return rate;
}

/**
 * Typed settlement failure. Thrown inside the approval transaction so every write
 * (attendance, ledger rows, report markers) rolls back together; the review route
 * converts it into the documented error shape.
 */
export class SettlementError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = "SettlementError";
    this.code = code;
    this.status = status;
  }
}
