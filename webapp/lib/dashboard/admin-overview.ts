import "server-only";

import { whatsAppFailureSince } from "../messaging/failures";
import { prisma } from "../prisma";
import { zonedDayRangeUtc, zonedYmd } from "../schedules/recurrence";

/**
 * Admin home (owner, 2026-10-31): what needs the Admin, this month's money and the
 * week's sessions. Every range is in the viewer's own zone. Money is summed per
 * currency (never mixed); "unpaid" is PENDING invoices (invoices have no due date,
 * so nothing is called overdue).
 */
export async function getAdminActionCounts(academyId: string) {
  const [reports, applications, sessionRequests, complaints] = await Promise.all([
    prisma.report.count({ where: { academyId, status: "SUBMITTED" } }),
    prisma.application.count({ where: { academyId, status: { in: ["NEW", "REVIEWED"] } } }),
    prisma.sessionRequest.count({ where: { academyId, status: "PENDING" } }),
    prisma.complaint.count({ where: { academyId, status: { in: ["NEW", "IN_PROGRESS"] } } }),
  ]);
  return { reports, applications, sessionRequests, complaints };
}

/** The viewer's current calendar month as a UTC half-open range. */
export function monthRangeUtc(now: Date, timeZone: string) {
  const [year, month] = zonedYmd(now, timeZone).split("-").map(Number);
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const next = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return { start: zonedDayRangeUtc(first, timeZone).start, end: zonedDayRangeUtc(next, timeZone).start };
}

type PaidGroup = { currency: string; _sum: { amountMinor: bigint | null }; _count: { _all: number } };
const paidRows = (rows: PaidGroup[]) =>
  rows
    .map((row) => ({ currency: row.currency, amountMinor: row._sum.amountMinor ?? BigInt(0), count: row._count._all }))
    .sort((a, b) => a.currency.localeCompare(b.currency));

/** ADMIN only (money). `today` = invoices paid on the viewer's calendar day. */
export async function getMonthMoney(academyId: string, now: Date, timeZone: string) {
  const { start, end } = monthRangeUtc(now, timeZone);
  const day = zonedDayRangeUtc(zonedYmd(now, timeZone), timeZone);
  const paidIn = (from: Date, to: Date) =>
    prisma.invoice.groupBy({
      by: ["currency"],
      where: { academyId, status: "PAID", paidAt: { gte: from, lt: to } },
      _sum: { amountMinor: true },
      _count: { _all: true },
    });
  const [paid, today, unpaid, failed, pastDueRenewals] = await Promise.all([
    paidIn(start, end),
    paidIn(day.start, day.end),
    prisma.invoice.count({ where: { academyId, status: "PENDING" } }),
    prisma.invoice.count({ where: { academyId, status: "FAILED" } }),
    prisma.billingSubscription.count({ where: { academyId, status: "PAST_DUE" } }),
  ]);
  return { paid: paidRows(paid), today: paidRows(today), unpaid, failed, pastDueRenewals };
}

/** Dashboard cut-off for "package almost used up": this many sessions left or fewer (display only). */
export const LOW_CREDIT_SESSIONS = 2;

/** Teacher payroll owed: only positive per-teacher balances count (a negative one is not money owed). */
export function summarizePayrollDue(rows: { teacherId: string; currency: string; _sum: { amountMinor: number | null } }[]) {
  const byCurrency = new Map<string, { currency: string; amountMinor: number; teachers: number }>();
  for (const row of rows) {
    const amount = row._sum.amountMinor ?? 0;
    if (amount <= 0) continue;
    const entry = byCurrency.get(row.currency) ?? { currency: row.currency, amountMinor: 0, teachers: 0 };
    entry.amountMinor += amount;
    entry.teachers += 1;
    byCurrency.set(row.currency, entry);
  }
  return [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/**
 * ADMIN only (owner, 2026-12-06): payroll owed (PayrollLedger), active packages and those
 * nearly used up (SubscriptionLedger), recent WhatsApp delivery failures, Free Trial
 * conversion, and active student/teacher counts.
 */
export async function getAdminFollowUps(academyId: string, now: Date) {
  const [payroll, activePackages, credit, whatsappFailed, completed, converted, students, teachers] = await Promise.all([
    prisma.payrollLedger.groupBy({ by: ["teacherId", "currency"], where: { academyId }, _sum: { amountMinor: true } }),
    prisma.subscription.count({ where: { academyId, status: "ACTIVE" } }),
    prisma.subscriptionLedger.groupBy({
      by: ["subscriptionId"],
      where: { academyId, subscription: { status: "ACTIVE" } },
      _sum: { sessionsDelta: true },
    }),
    prisma.notificationJob.count({
      where: { academyId, status: "FAILED", scheduledFor: { gte: whatsAppFailureSince(now) } },
    }),
    prisma.trialSession.count({ where: { status: "COMPLETED", sessionStudent: { session: { academyId } } } }),
    prisma.trialConversion.count({ where: { academyId } }),
    prisma.student.count({ where: { academyId, user: { isActive: true } } }),
    prisma.teacher.count({ where: { academyId, user: { isActive: true } } }),
  ]);
  return {
    payrollDue: summarizePayrollDue(payroll),
    activePackages,
    lowCredit: credit.filter((row) => (row._sum.sessionsDelta ?? 0) <= LOW_CREDIT_SESSIONS).length,
    whatsappFailed,
    trials: { completed, converted },
    students,
    teachers,
  };
}

/**
 * Supervisor home (owner, 2026-10-31): teachers with late session reports or missing
 * monthly reports, most flags first. Names and counts only (no money).
 */
export async function getTeacherAlerts(academyId: string, limit = 6) {
  const groups = await prisma.teacherFlag.groupBy({
    by: ["teacherId", "flagType"],
    where: { academyId },
    _count: { _all: true },
  });
  const byTeacher = new Map<string, { late: number; monthly: number }>();
  for (const group of groups) {
    const entry = byTeacher.get(group.teacherId) ?? { late: 0, monthly: 0 };
    if (group.flagType === "LATE_REPORT") entry.late += group._count._all;
    else entry.monthly += group._count._all;
    byTeacher.set(group.teacherId, entry);
  }
  const teachers = byTeacher.size
    ? await prisma.teacher.findMany({ where: { id: { in: [...byTeacher.keys()] } }, select: { id: true, user: { select: { displayName: true } } } })
    : [];
  return teachers
    .map((teacher) => ({ teacherId: teacher.id, name: teacher.user.displayName, ...byTeacher.get(teacher.id)! }))
    .sort((a, b) => b.late + b.monthly - (a.late + a.monthly))
    .slice(0, limit);
}
