import "server-only";

import { prisma } from "../prisma";
import { monthRangeUtc } from "../dashboard/admin-overview";
import { zonedDayRangeUtc, zonedYmd } from "../schedules/recurrence";
import { estimatePendingEarnings, getRatesForSessions, getUncreditedPendingSessions } from "./rates";

/**
 * Teacher earnings summary (owner, 2026-12-06), shared by the Teacher dashboard and
 * /teacher/payroll. The append-only PayrollLedger is the only source of truth
 * (SESSION_CREDIT > 0, ADMIN_ADJUSTMENT signed, DISBURSEMENT < 0); amounts are summed in
 * the database so no history cap can cut the balance, and currencies are never mixed.
 * "Pending" is the existing approval estimate (uncredited submitted reports × rate).
 */
export type TeacherCurrencySummary = {
  currency: string;
  /** Outstanding payable: everything credited or adjusted minus payouts. */
  balanceMinor: number;
  /** Earned to date: session credits plus Admin adjustments. */
  earnedMinor: number;
  /** Paid out to date (positive). */
  paidMinor: number;
  /** Approved earnings for sessions held this calendar month (teacher's zone), plus adjustments posted this month. */
  monthEarnedMinor: number;
  /** Payable teaching minutes of approved sessions held this month. */
  monthPaidMinutes: number;
  /** Approved earnings for sessions held today (teacher's zone), plus adjustments posted today. */
  todayEarnedMinor: number;
  /** Payable teaching minutes of approved sessions held today. */
  todayPaidMinutes: number;
  /** Submitted reports not yet approved, at the effective rate. */
  pendingMinor: number;
};

export type TeacherPaymentStatus = "DUE" | "AWAITING_APPROVAL" | "SETTLED" | "NONE";

type LedgerGroup = {
  currency: string;
  entryType: string;
  _sum: { amountMinor: number | null; minutesCredited: number | null };
};

export function summarizeTeacherLedger(
  all: readonly LedgerGroup[],
  month: readonly LedgerGroup[],
  pendingByCurrency: ReadonlyMap<string, number>,
  today: readonly LedgerGroup[] = [],
): TeacherCurrencySummary[] {
  const byCurrency = new Map<string, TeacherCurrencySummary>();
  const row = (currency: string) => {
    let entry = byCurrency.get(currency);
    if (!entry) {
      entry = { currency, balanceMinor: 0, earnedMinor: 0, paidMinor: 0, monthEarnedMinor: 0, monthPaidMinutes: 0, todayEarnedMinor: 0, todayPaidMinutes: 0, pendingMinor: 0 };
      byCurrency.set(currency, entry);
    }
    return entry;
  };
  for (const group of all) {
    const amount = group._sum.amountMinor ?? 0;
    const entry = row(group.currency);
    entry.balanceMinor += amount;
    if (group.entryType === "DISBURSEMENT") entry.paidMinor -= amount;
    else entry.earnedMinor += amount;
  }
  for (const group of month) {
    if (group.entryType === "DISBURSEMENT") continue;
    const entry = row(group.currency);
    entry.monthEarnedMinor += group._sum.amountMinor ?? 0;
    if (group.entryType === "SESSION_CREDIT") entry.monthPaidMinutes += group._sum.minutesCredited ?? 0;
  }
  for (const group of today) {
    if (group.entryType === "DISBURSEMENT") continue;
    const entry = row(group.currency);
    entry.todayEarnedMinor += group._sum.amountMinor ?? 0;
    if (group.entryType === "SESSION_CREDIT") entry.todayPaidMinutes += group._sum.minutesCredited ?? 0;
  }
  for (const [currency, amount] of pendingByCurrency) row(currency).pendingMinor += amount;
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

function paymentStatus(rows: readonly TeacherCurrencySummary[], hasLedger: boolean): TeacherPaymentStatus {
  if (rows.some((row) => row.balanceMinor > 0)) return "DUE";
  if (rows.some((row) => row.pendingMinor > 0)) return "AWAITING_APPROVAL";
  return hasLedger ? "SETTLED" : "NONE";
}

/** Approval estimate for submitted, attended, not-yet-credited reports (moved from /teacher/payroll). */
async function getPendingEarnings(academyId: string, teacherId: string) {
  const pendingReports = await prisma.report.findMany({
    where: { academyId, teacherId, status: "SUBMITTED", attendanceOutcome: "ATTENDED" },
    select: { sessionId: true, session: { select: { durationMinutes: true, scheduledStart: true } } },
    take: 50,
  });
  if (!pendingReports.length) return { byCurrency: new Map<string, number>(), unavailableCount: 0 };
  const pendingSessionIds = [...new Set(pendingReports.map((report) => report.sessionId))];
  const credited = await prisma.payrollLedger.findMany({
    where: { academyId, teacherId, entryType: "SESSION_CREDIT", sessionId: { in: pendingSessionIds } },
    select: { sessionId: true },
  });
  const pendingSessions = getUncreditedPendingSessions(
    pendingReports.map((report) => ({
      sessionId: report.sessionId,
      durationMinutes: report.session.durationMinutes,
      scheduledStart: report.session.scheduledStart,
    })),
    new Set(credited.flatMap((entry) => (entry.sessionId ? [entry.sessionId] : []))),
  );
  const rates = await getRatesForSessions(prisma, academyId, teacherId, pendingSessions.map((session) => session.scheduledStart));
  return estimatePendingEarnings(pendingSessions, rates);
}

/**
 * Earnings attributed to a period (owner 2026-12-06): a session credit belongs to the day
 * the session was held, whenever its report was approved; an Admin adjustment has no
 * session and belongs to the day it was posted. Payouts never count as earnings.
 */
function earnedInPeriod(range: { start: Date; end: Date }) {
  const window = { gte: range.start, lt: range.end };
  return [
    { entryType: "SESSION_CREDIT" as const, session: { scheduledStart: window } },
    { entryType: "ADMIN_ADJUSTMENT" as const, createdAt: window },
  ];
}

export async function getTeacherEarningsSummary(academyId: string, teacherId: string, now: Date, timeZone: string) {
  const month = monthRangeUtc(now, timeZone);
  const today = zonedDayRangeUtc(zonedYmd(now, timeZone), timeZone);
  const sums = { amountMinor: true, minutesCredited: true } as const;
  const [all, monthRows, todayRows, pending] = await Promise.all([
    prisma.payrollLedger.groupBy({ by: ["currency", "entryType"], where: { academyId, teacherId }, _sum: sums }),
    prisma.payrollLedger.groupBy({ by: ["currency", "entryType"], where: { academyId, teacherId, OR: earnedInPeriod(month) }, _sum: sums }),
    prisma.payrollLedger.groupBy({ by: ["currency", "entryType"], where: { academyId, teacherId, OR: earnedInPeriod(today) }, _sum: sums }),
    getPendingEarnings(academyId, teacherId),
  ]);
  const currencies = summarizeTeacherLedger(all, monthRows, pending.byCurrency, todayRows);
  return { currencies, pendingWithoutRate: pending.unavailableCount, status: paymentStatus(currencies, all.length > 0) };
}
