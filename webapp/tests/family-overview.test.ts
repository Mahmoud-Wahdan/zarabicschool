/**
 * Student and Guardian "next steps" (owner, 2026-12-06): next class, remaining sessions,
 * package state and recent attendance per child, from the existing ledgers.
 */
import { getChildOverviews, getLatestObjectives, packageSummary } from "../lib/dashboard/family-overview";
import { prisma } from "../lib/prisma";
import { getMonthlyReportForViewer } from "../lib/reports/monthly";

jest.mock("server-only", () => ({}));
jest.mock("../lib/reports/monthly", () => ({ getMonthlyReportForViewer: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    monthlyReport: { findFirst: jest.fn() },
    subscription: { findMany: jest.fn() },
    session: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    sessionReservation: { count: jest.fn().mockResolvedValue(0) },
    sessionStudent: { groupBy: jest.fn() },
    invoice: { count: jest.fn() },
  },
}));

describe("packageSummary", () => {
  test("sums remaining sessions over ACTIVE packages only", () => {
    expect(
      packageSummary([
        { status: "ACTIVE", ledgerEntries: [{ sessionsDelta: 8 }, { sessionsDelta: -3 }] },
        { status: "ACTIVE", ledgerEntries: [{ sessionsDelta: 4 }] },
        { status: "EXHAUSTED", ledgerEntries: [{ sessionsDelta: 8 }, { sessionsDelta: -8 }] },
      ]),
    ).toEqual({ state: "ACTIVE", remaining: 9 });
  });

  test.each([
    [[{ status: "EXHAUSTED", ledgerEntries: [] }], "ENDED"],
    [[{ status: "EXPIRED", ledgerEntries: [] }], "ENDED"],
    [[], "NONE"],
  ])("no active package → %#", (subscriptions, state) => {
    expect(packageSummary(subscriptions as never)).toEqual({ state, remaining: 0 });
  });
});

describe("getChildOverviews", () => {
  const now = new Date("2026-12-06T10:00:00Z");

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(prisma.subscription.findMany).mockResolvedValue([
      { studentId: "c1", status: "ACTIVE", ledgerEntries: [{ sessionsDelta: 2 }] },
    ] as never);
    jest.mocked(prisma.session.findFirst).mockResolvedValue(null as never);
    jest.mocked(prisma.sessionStudent.groupBy).mockResolvedValue([
      { studentId: "c1", attendanceStatus: "ATTENDED", _count: { _all: 5 } },
      { studentId: "c1", attendanceStatus: "STUDENT_ABSENT", _count: { _all: 1 } },
    ] as never);
    jest.mocked(prisma.invoice.count).mockResolvedValue(1 as never);
  });

  test("one overview per child, scoped to the academy, attendance from the last 30 days", async () => {
    const [c1, c2] = await getChildOverviews("academy-1", ["c1", "c2"], now, { withInvoices: true });

    expect(c1).toMatchObject({ studentId: "c1", package: { state: "ACTIVE", remaining: 2 }, attendance: { attended: 5, absent: 1 }, pendingInvoices: 1 });
    expect(c2).toMatchObject({ studentId: "c2", package: { state: "NONE", remaining: 0 }, attendance: { attended: 0, absent: 0 } });
    expect(jest.mocked(prisma.subscription.findMany).mock.calls[0][0]!.where).toEqual({ academyId: "academy-1", studentId: { in: ["c1", "c2"] } });
    expect(jest.mocked(prisma.sessionStudent.groupBy).mock.calls[0][0]).toMatchObject({
      where: {
        studentId: { in: ["c1", "c2"] },
        session: { academyId: "academy-1", scheduledStart: { gte: new Date("2026-11-06T10:00:00.000Z"), lt: now } },
      },
    });
    expect(prisma.invoice.count).toHaveBeenCalledWith({ where: { academyId: "academy-1", studentId: "c1", status: "PENDING" } });
  });

  test("finance blocked → invoices are never queried", async () => {
    const [c1] = await getChildOverviews("academy-1", ["c1"], now, { withInvoices: false });
    expect(c1.pendingInvoices).toBeNull();
    expect(prisma.invoice.count).not.toHaveBeenCalled();
  });
});

describe("getLatestObjectives", () => {
  const viewer = { userId: "g-u", role: "GUARDIAN" as const, academyId: "academy-1" };

  test("reads the latest month through the monthly-report visibility entry point", async () => {
    jest.mocked(prisma.monthlyReport.findFirst).mockResolvedValue({ monthKey: "2026-11" } as never);
    jest.mocked(getMonthlyReportForViewer).mockResolvedValue({ nextMonthObjectives: "Finish Juz Amma", monthKey: "2026-11" } as never);

    await expect(getLatestObjectives(viewer, "c1")).resolves.toEqual({ monthKey: "2026-11", objectives: "Finish Juz Amma" });
    expect(prisma.monthlyReport.findFirst).toHaveBeenCalledWith({
      where: { academyId: "academy-1", studentId: "c1", nextMonthObjectives: { not: null } },
      orderBy: { monthKey: "desc" },
      select: { monthKey: true },
    });
    expect(getMonthlyReportForViewer).toHaveBeenCalledWith(viewer, "c1", "2026-11");
  });

  test("not visible to this viewer → nothing", async () => {
    jest.mocked(prisma.monthlyReport.findFirst).mockResolvedValue({ monthKey: "2026-11" } as never);
    jest.mocked(getMonthlyReportForViewer).mockResolvedValue(null);
    await expect(getLatestObjectives(viewer, "c1")).resolves.toBeNull();
  });
});
