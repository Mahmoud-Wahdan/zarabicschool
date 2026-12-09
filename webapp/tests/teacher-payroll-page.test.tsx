/**
 * /teacher/payroll balance cards come from the ledger summary (whole ledger, summed in the
 * database), not from the 100 most recent rows shown in the history table.
 */
import { renderToStaticMarkup } from "react-dom/server";

import TeacherPayrollPage from "../app/[locale]/teacher/payroll/page";
import { getTeacherEarningsSummary } from "../lib/payroll/teacher-summary";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => (key: string) => key,
}));
jest.mock("../lib/dal", () => ({
  requireRole: async () => ({ id: "user-1", academyId: "academy-1", role: "TEACHER", displayName: "T", timezone: "Africa/Cairo" }),
}));
jest.mock("../app/_components/dashboard-shell", () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => children }));
jest.mock("../lib/payroll/teacher-summary", () => ({ getTeacherEarningsSummary: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    teacher: { findUnique: jest.fn() },
    payrollLedger: { findMany: jest.fn() },
    earningsInquiry: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));
// Batch 5 B5-23 inquiry UI needs the app router and translations; covered separately.
jest.mock("../app/_components/payroll/earnings-inquiries", () => ({ InquiryList: () => null, OpenInquiryButton: () => null }));

test("balance card shows the summary balance, not the sum of the visible history rows", async () => {
  jest.mocked(prisma.teacher.findUnique).mockResolvedValue({ id: "teacher-1" } as never);
  // Only one recent row is visible in the history list...
  jest.mocked(prisma.payrollLedger.findMany).mockResolvedValue([
    { id: "e1", entryType: "SESSION_CREDIT", amountMinor: 1_000, currency: "EGP", minutesCredited: 60, hourlyRateSnapshotMinor: 1_000, reason: null, adjustmentCategory: null, reportId: null, createdById: null, createdAt: new Date(), session: null },
  ] as never);
  // ...but the whole ledger holds much more.
  jest.mocked(getTeacherEarningsSummary).mockResolvedValue({
    currencies: [{ currency: "EGP", balanceMinor: 250_000, earnedMinor: 300_000, paidMinor: 50_000, monthEarnedMinor: 1_000, monthPaidMinutes: 60, todayEarnedMinor: 0, todayPaidMinutes: 0, pendingMinor: 0 }],
    pendingWithoutRate: 0,
    status: "DUE",
  });

  const html = renderToStaticMarkup(await TeacherPayrollPage());

  expect(getTeacherEarningsSummary).toHaveBeenCalledWith("academy-1", "teacher-1", expect.any(Date), "Africa/Cairo");
  expect(html).toContain("2,500.00");
  expect(html).not.toMatch(/balanceLabel[^<]*<\/h2><p[^>]*>[^<]*10\.00/);
});
