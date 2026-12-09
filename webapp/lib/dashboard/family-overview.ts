import "server-only";

import { prisma } from "../prisma";
import { getMonthlyReportForViewer, type Viewer } from "../reports/monthly";

const ATTENDANCE_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

export type PackageSummary = { state: "ACTIVE" | "ENDED" | "NONE"; remaining: number };

/** Remaining sessions = SubscriptionLedger balance over ACTIVE packages (same rule as credit reservation). */
export function packageSummary(subscriptions: { status: string; ledgerEntries: { sessionsDelta: number }[] }[]): PackageSummary {
  const active = subscriptions.filter((subscription) => subscription.status === "ACTIVE");
  if (active.length) {
    const remaining = active.reduce((sum, item) => sum + item.ledgerEntries.reduce((total, entry) => total + entry.sessionsDelta, 0), 0);
    return { state: "ACTIVE", remaining };
  }
  return { state: subscriptions.length ? "ENDED" : "NONE", remaining: 0 };
}

/**
 * Student/Guardian home (owner, 2026-12-06): per child, the next class (with teacher),
 * package state and remaining sessions, attendance in the last 30 days, and — only when
 * the viewer may see finance (`withInvoices`) — the number of unpaid invoices.
 */
export async function getChildOverviews(academyId: string, studentIds: string[], now: Date, { withInvoices }: { withInvoices: boolean }) {
  const [subscriptions, attendance, perChild] = await Promise.all([
    prisma.subscription.findMany({
      where: { academyId, studentId: { in: studentIds } },
      select: { studentId: true, status: true, ledgerEntries: { select: { sessionsDelta: true } } },
    }),
    prisma.sessionStudent.groupBy({
      by: ["studentId", "attendanceStatus"],
      where: { studentId: { in: studentIds }, session: { academyId, scheduledStart: { gte: new Date(now.getTime() - ATTENDANCE_LOOKBACK_MS), lt: now } } },
      _count: { _all: true },
    }),
    Promise.all(
      studentIds.map((studentId) =>
        Promise.all([
          prisma.session.findFirst({
            where: { academyId, status: "SCHEDULED", scheduledEnd: { gt: now }, students: { some: { studentId } } },
            orderBy: { scheduledStart: "asc" },
            select: {
              id: true,
              scheduledStart: true,
              scheduledEnd: true,
              subject: { select: { nameAr: true, nameEn: true } },
              teacher: { select: { user: { select: { displayName: true } } } },
            },
          }),
          withInvoices ? prisma.invoice.count({ where: { academyId, studentId, status: "PENDING" } }) : Promise.resolve(null),
          // Batch 5 (E2, §8): lessons held for makeups (reserved on an absence or a missed session) and the
          // makeups already booked. Lesson counts only, never money.
          prisma.sessionReservation.count({
            where: {
              academyId,
              studentId,
              status: "RESERVED",
              session: { OR: [{ status: "MISSED" }, { students: { some: { studentId, attendanceStatus: "STUDENT_ABSENT" } } }] },
            },
          }),
          prisma.session.findMany({
            where: { academyId, status: "SCHEDULED", scheduledEnd: { gt: now }, replacementForSessionId: { not: null }, students: { some: { studentId } } },
            orderBy: { scheduledStart: "asc" },
            take: 3,
            select: { id: true, scheduledStart: true, subject: { select: { nameAr: true, nameEn: true } } },
          }),
        ]),
      ),
    ),
  ]);
  return studentIds.map((studentId, index) => {
    const rows = attendance.filter((row) => row.studentId === studentId);
    const count = (status: string) => rows.find((row) => row.attendanceStatus === status)?._count._all ?? 0;
    const [nextSession, pendingInvoices, heldMakeupLessons, upcomingMakeups] = perChild[index];
    return {
      studentId,
      nextSession,
      package: packageSummary(subscriptions.filter((subscription) => subscription.studentId === studentId)),
      attendance: { attended: count("ATTENDED"), absent: count("STUDENT_ABSENT") },
      pendingInvoices,
      makeups: { held: heldMakeupLessons, upcoming: upcomingMakeups },
    };
  });
}

/**
 * Latest next-month objectives for a child, read through the monthly-report visibility
 * entry point (CONTEXT §9) so field-level rules stay in one place. Null when none or not
 * visible to this viewer.
 */
export async function getLatestObjectives(viewer: Viewer, studentId: string) {
  const latest = await prisma.monthlyReport.findFirst({
    where: { academyId: viewer.academyId, studentId, nextMonthObjectives: { not: null } },
    orderBy: { monthKey: "desc" },
    select: { monthKey: true },
  });
  if (!latest) return null;
  const view = await getMonthlyReportForViewer(viewer, studentId, latest.monthKey);
  return view?.nextMonthObjectives ? { monthKey: latest.monthKey, objectives: view.nextMonthObjectives } : null;
}
