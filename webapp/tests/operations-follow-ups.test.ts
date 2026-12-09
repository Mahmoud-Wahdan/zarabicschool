/**
 * Staff follow-ups (owner directive 2026-12-06 §4/§8), operational and finance-free:
 * - ended sessions nobody opened through the platform and nobody reported on — a
 *   "possibly missed" list for staff to resolve; the status is NOT changed automatically
 *   (TD-TR-05: attendance is never inferred from Zoom; people may join Zoom directly);
 * - submitted session reports waiting for review longer than the 7-day approval policy.
 */
import { getStaffFollowUps, UNATTENDED_LOOKBACK_HOURS } from "../lib/dashboard/operations-queues";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    session: { findMany: jest.fn() },
    report: { count: jest.fn() },
    sessionReportReopening: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));
// Batch 5: the makeup queue has its own query module; its rules are covered by the makeup tests.
jest.mock("../lib/scheduling/makeup", () => ({ getMakeupFollowUps: jest.fn().mockResolvedValue([]) }));

const now = new Date("2026-12-06T15:00:00Z");

test("lists ended sessions with no platform join and no report, and counts overdue reviews", async () => {
  jest.mocked(prisma.session.findMany).mockResolvedValue([
    { id: "s1", scheduledStart: new Date("2026-12-06T12:00:00Z"), teacher: { user: { displayName: "Hemmat" } }, subject: { nameAr: "قرآن", nameEn: "Quran" } },
  ] as never);
  jest.mocked(prisma.report.count).mockResolvedValue(4 as never);

  const result = await getStaffFollowUps("academy-1", now);

  expect(result).toEqual({
    unattended: [{ id: "s1", scheduledStart: new Date("2026-12-06T12:00:00Z"), teacherName: "Hemmat", subject: { nameAr: "قرآن", nameEn: "Quran" } }],
    reviewsOverdue: 4,
    makeups: [],
    reopenings: [],
  });
  expect(jest.mocked(prisma.session.findMany).mock.calls[0][0]!.where).toEqual({
    academyId: "academy-1",
    status: "SCHEDULED",
    scheduledEnd: { gte: new Date(now.getTime() - UNATTENDED_LOOKBACK_HOURS * 3_600_000), lte: now },
    joinClicks: { none: {} },
    reports: { none: {} },
  });
  expect(jest.mocked(prisma.report.count).mock.calls[0][0]!.where).toEqual({
    academyId: "academy-1",
    status: "SUBMITTED",
    submittedAt: { lt: new Date("2026-11-29T15:00:00Z") },
  });
});

test("never selects money fields", async () => {
  jest.mocked(prisma.session.findMany).mockResolvedValue([] as never);
  jest.mocked(prisma.report.count).mockResolvedValue(0 as never);
  await getStaffFollowUps("academy-1", now);
  const select = JSON.stringify(jest.mocked(prisma.session.findMany).mock.calls[0][0]!.select);
  expect(select).not.toMatch(/amount|rate|price|invoice|payroll/i);
});
