/**
 * Teacher earnings summary (owner, 2026-12-06): one ledger-based summary for the Teacher
 * dashboard and /teacher/payroll. PayrollLedger stays the only source of truth:
 * SESSION_CREDIT > 0, ADMIN_ADJUSTMENT signed, DISBURSEMENT < 0; currencies never mix.
 */
import { getTeacherEarningsSummary, summarizeTeacherLedger } from "../lib/payroll/teacher-summary";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    payrollLedger: { groupBy: jest.fn(), findMany: jest.fn() },
    report: { findMany: jest.fn() },
    teacherRatePolicyEvent: { findMany: jest.fn() },
    academyTeacherRate: { findMany: jest.fn() },
  },
}));

const group = (currency: string, entryType: string, amountMinor: number, minutes: number | null = null) => ({
  currency,
  entryType,
  _sum: { amountMinor, minutesCredited: minutes },
});

describe("summarizeTeacherLedger", () => {
  test("balance, earned, paid and this month's figures per currency", () => {
    const [egp] = summarizeTeacherLedger(
      [group("EGP", "SESSION_CREDIT", 90_000, 900), group("EGP", "ADMIN_ADJUSTMENT", -5_000), group("EGP", "DISBURSEMENT", -60_000)],
      [group("EGP", "SESSION_CREDIT", 20_000, 240), group("EGP", "ADMIN_ADJUSTMENT", 1_000)],
      new Map([["EGP", 7_500]]),
    );
    expect(egp).toEqual({
      currency: "EGP",
      balanceMinor: 25_000,
      earnedMinor: 85_000,
      paidMinor: 60_000,
      monthEarnedMinor: 21_000,
      monthPaidMinutes: 240,
      todayEarnedMinor: 0,
      todayPaidMinutes: 0,
      pendingMinor: 7_500,
    });
  });

  test("two currencies stay apart and a pending-only currency still shows", () => {
    const rows = summarizeTeacherLedger(
      [group("EGP", "SESSION_CREDIT", 10_000, 60), group("USD", "SESSION_CREDIT", 2_000, 60)],
      [],
      new Map([["GBP", 500]]),
    );
    expect(rows.map((row) => [row.currency, row.balanceMinor, row.pendingMinor])).toEqual([
      ["EGP", 10_000, 0],
      ["GBP", 0, 500],
      ["USD", 2_000, 0],
    ]);
  });
});

describe("getTeacherEarningsSummary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(prisma.report.findMany).mockResolvedValue([] as never);
  });

  test.each([
    [[group("EGP", "SESSION_CREDIT", 1_000, 60)], "DUE"],
    [[group("EGP", "SESSION_CREDIT", 1_000, 60), group("EGP", "DISBURSEMENT", -1_000)], "SETTLED"],
    [[], "NONE"],
  ])("status from the ledger %#", async (all, status) => {
    jest.mocked(prisma.payrollLedger.groupBy).mockResolvedValueOnce(all as never).mockResolvedValueOnce([] as never);
    const summary = await getTeacherEarningsSummary("academy-1", "teacher-1", new Date("2026-12-06T10:00:00Z"), "Africa/Cairo");
    expect(summary.status).toBe(status);
  });

  test("aggregates the whole ledger (no row cap); month and today follow the session date", async () => {
    jest.mocked(prisma.payrollLedger.groupBy).mockResolvedValue([] as never);
    await getTeacherEarningsSummary("academy-1", "teacher-1", new Date("2026-12-06T10:00:00Z"), "Africa/Cairo");
    const [allArgs, monthArgs, todayArgs] = jest.mocked(prisma.payrollLedger.groupBy).mock.calls.map((call) => call[0] as { where: Record<string, unknown>; take?: number });
    expect(allArgs.where).toEqual({ academyId: "academy-1", teacherId: "teacher-1" });
    expect(allArgs.take).toBeUndefined();
    // Cairo is UTC+2 in December: the month starts 2026-11-30T22:00Z. Session credits
    // count in the month the session was held; adjustments in the month they were posted.
    const month = { gte: new Date("2026-11-30T22:00:00.000Z"), lt: new Date("2026-12-31T22:00:00.000Z") };
    expect(monthArgs.where).toEqual({
      academyId: "academy-1",
      teacherId: "teacher-1",
      OR: [
        { entryType: "SESSION_CREDIT", session: { scheduledStart: month } },
        { entryType: "ADMIN_ADJUSTMENT", createdAt: month },
      ],
    });
    const today = { gte: new Date("2026-12-05T22:00:00.000Z"), lt: new Date("2026-12-06T22:00:00.000Z") };
    expect(todayArgs.where).toEqual({
      academyId: "academy-1",
      teacherId: "teacher-1",
      OR: [
        { entryType: "SESSION_CREDIT", session: { scheduledStart: today } },
        { entryType: "ADMIN_ADJUSTMENT", createdAt: today },
      ],
    });
  });

  test("today's approved earnings and hours are reported per currency", async () => {
    jest.mocked(prisma.payrollLedger.groupBy)
      .mockResolvedValueOnce([group("EGP", "SESSION_CREDIT", 3_000, 90)] as never)
      .mockResolvedValueOnce([group("EGP", "SESSION_CREDIT", 3_000, 90)] as never)
      .mockResolvedValueOnce([group("EGP", "SESSION_CREDIT", 1_000, 30)] as never);
    const summary = await getTeacherEarningsSummary("academy-1", "teacher-1", new Date("2026-12-06T10:00:00Z"), "Africa/Cairo");
    expect(summary.currencies[0]).toMatchObject({ todayEarnedMinor: 1_000, todayPaidMinutes: 30 });
  });
});
