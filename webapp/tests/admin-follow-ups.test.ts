/**
 * Admin daily administration figures (owner, 2026-12-06). Money stays per currency and
 * Admin-only; package and payroll figures come from their existing ledgers.
 */
import { getAdminFollowUps, getMonthMoney, LOW_CREDIT_SESSIONS, summarizePayrollDue } from "../lib/dashboard/admin-overview";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    invoice: { groupBy: jest.fn(), count: jest.fn() },
    billingSubscription: { count: jest.fn() },
    payrollLedger: { groupBy: jest.fn() },
    subscription: { count: jest.fn() },
    subscriptionLedger: { groupBy: jest.fn() },
    notificationJob: { count: jest.fn() },
    trialSession: { count: jest.fn() },
    trialConversion: { count: jest.fn() },
    student: { count: jest.fn() },
    teacher: { count: jest.fn() },
  },
}));

const now = new Date("2026-12-06T10:00:00Z");

beforeEach(() => jest.clearAllMocks());

test("payroll due adds only positive teacher balances, per currency", () => {
  expect(
    summarizePayrollDue([
      { teacherId: "a", currency: "EGP", _sum: { amountMinor: 50_000 } },
      { teacherId: "b", currency: "EGP", _sum: { amountMinor: -2_000 } },
      { teacherId: "c", currency: "EGP", _sum: { amountMinor: 10_000 } },
      { teacherId: "a", currency: "USD", _sum: { amountMinor: 3_000 } },
      { teacherId: "d", currency: "USD", _sum: { amountMinor: 0 } },
    ]),
  ).toEqual([
    { currency: "EGP", amountMinor: 60_000, teachers: 2 },
    { currency: "USD", amountMinor: 3_000, teachers: 1 },
  ]);
});

test("getMonthMoney adds today's paid invoices and failed payments", async () => {
  jest.mocked(prisma.invoice.groupBy)
    .mockResolvedValueOnce([{ currency: "EGP", _sum: { amountMinor: BigInt(90_000) }, _count: { _all: 3 } }] as never)
    .mockResolvedValueOnce([{ currency: "EGP", _sum: { amountMinor: BigInt(30_000) }, _count: { _all: 1 } }] as never);
  jest.mocked(prisma.invoice.count).mockResolvedValueOnce(4 as never).mockResolvedValueOnce(2 as never);
  jest.mocked(prisma.billingSubscription.count).mockResolvedValue(1 as never);

  const money = await getMonthMoney("academy-1", now, "Africa/Cairo");

  expect(money.today).toEqual([{ currency: "EGP", amountMinor: BigInt(30_000), count: 1 }]);
  expect(money.unpaid).toBe(4);
  expect(money.failed).toBe(2);
  const todayArgs = jest.mocked(prisma.invoice.groupBy).mock.calls[1][0] as { where: { paidAt: unknown } };
  // Cairo day 2026-12-06 = 2026-12-05T22:00Z .. 2026-12-06T22:00Z
  expect(todayArgs.where.paidAt).toEqual({ gte: new Date("2026-12-05T22:00:00.000Z"), lt: new Date("2026-12-06T22:00:00.000Z") });
});

test("getAdminFollowUps counts packages near exhaustion, delivery failures and trial conversion", async () => {
  jest.mocked(prisma.payrollLedger.groupBy).mockResolvedValue([{ teacherId: "a", currency: "EGP", _sum: { amountMinor: 1_000 } }] as never);
  jest.mocked(prisma.subscription.count).mockResolvedValue(10 as never);
  jest.mocked(prisma.subscriptionLedger.groupBy).mockResolvedValue([
    { subscriptionId: "s1", _sum: { sessionsDelta: 0 } },
    { subscriptionId: "s2", _sum: { sessionsDelta: LOW_CREDIT_SESSIONS } },
    { subscriptionId: "s3", _sum: { sessionsDelta: LOW_CREDIT_SESSIONS + 1 } },
  ] as never);
  jest.mocked(prisma.notificationJob.count).mockResolvedValue(5 as never);
  jest.mocked(prisma.trialSession.count).mockResolvedValue(8 as never);
  jest.mocked(prisma.trialConversion.count).mockResolvedValue(3 as never);
  jest.mocked(prisma.student.count).mockResolvedValue(40 as never);
  jest.mocked(prisma.teacher.count).mockResolvedValue(6 as never);

  const result = await getAdminFollowUps("academy-1", now);

  expect(result).toEqual({
    payrollDue: [{ currency: "EGP", amountMinor: 1_000, teachers: 1 }],
    activePackages: 10,
    lowCredit: 2,
    whatsappFailed: 5,
    trials: { completed: 8, converted: 3 },
    students: 40,
    teachers: 6,
  });
  expect(jest.mocked(prisma.subscriptionLedger.groupBy).mock.calls[0][0]).toMatchObject({
    where: { academyId: "academy-1", subscription: { status: "ACTIVE" } },
  });
  expect(prisma.notificationJob.count).toHaveBeenCalledWith({
    where: { academyId: "academy-1", status: "FAILED", scheduledFor: { gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } },
  });
});
