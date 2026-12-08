/**
 * Supervisor/Admin "needs attention now" queues (owner, 2026-12-06). Operational only:
 * nothing here loads invoice, payroll, price or rate fields.
 */
import { TEACHER_LATE_REMINDER_MINUTES } from "../lib/config/lateness";
import { getOperationsQueues } from "../lib/dashboard/operations-queues";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    trialBookingRequest: { count: jest.fn() },
    trialSession: { count: jest.fn() },
    session: { findMany: jest.fn() },
    sessionJoinClick: { findMany: jest.fn() },
  },
}));

const now = new Date("2026-12-06T15:10:00Z");
const minute = 60 * 1000;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(prisma.trialBookingRequest.count).mockResolvedValue(2 as never);
  jest.mocked(prisma.trialSession.count).mockResolvedValueOnce(3 as never).mockResolvedValueOnce(1 as never);
  jest.mocked(prisma.session.findMany).mockResolvedValue([
    { id: "late", scheduledStart: new Date(now.getTime() - 10 * minute), teacher: { userId: "t1", user: { displayName: "Hemmat" } }, subject: { nameAr: "قرآن", nameEn: "Quran" } },
    { id: "joined", scheduledStart: new Date(now.getTime() - 5 * minute), teacher: { userId: "t2", user: { displayName: "Omar" } }, subject: { nameAr: "عربي", nameEn: "Arabic" } },
  ] as never);
  jest.mocked(prisma.sessionJoinClick.findMany).mockResolvedValue([{ sessionId: "joined" }] as never);
});

test("trial queues are scoped to the academy", async () => {
  const queues = await getOperationsQueues("academy-1", now);

  expect(queues.trialRequests).toBe(2);
  expect(queues.trialsUpcoming).toBe(3);
  expect(queues.trialsNeedDecision).toBe(1);
  expect(prisma.trialBookingRequest.count).toHaveBeenCalledWith({ where: { status: "PENDING", entitlement: { academyId: "academy-1" } } });
  expect(prisma.trialSession.count).toHaveBeenNthCalledWith(1, {
    where: { status: "SCHEDULED", sessionStudent: { session: { academyId: "academy-1", scheduledStart: { gte: now } } } },
  });
  expect(prisma.trialSession.count).toHaveBeenNthCalledWith(2, {
    where: { status: "REVIEW_REQUIRED", sessionStudent: { session: { academyId: "academy-1" } } },
  });
});

test("late sessions: started past the teacher reminder, still running, teacher never opened the link", async () => {
  const queues = await getOperationsQueues("academy-1", now);

  expect(queues.lateUnstarted.map((row) => row.id)).toEqual(["late"]);
  expect(queues.lateUnstarted[0]).toMatchObject({ teacherName: "Hemmat", subject: { nameEn: "Quran" } });
  const args = jest.mocked(prisma.session.findMany).mock.calls[0][0]!;
  expect(args.where).toEqual({
    academyId: "academy-1",
    status: "SCHEDULED",
    scheduledStart: { lte: new Date(now.getTime() - TEACHER_LATE_REMINDER_MINUTES * minute) },
    scheduledEnd: { gt: now },
  });
  expect(jest.mocked(prisma.sessionJoinClick.findMany).mock.calls[0][0]!.where).toEqual({
    OR: [{ sessionId: "late", userId: "t1" }, { sessionId: "joined", userId: "t2" }],
  });
});

test("no money fields are selected", async () => {
  await getOperationsQueues("academy-1", now);
  const selected = JSON.stringify(jest.mocked(prisma.session.findMany).mock.calls[0][0]!.select);
  expect(selected).not.toMatch(/amount|price|rate|invoice|payroll/i);
});

test("no running sessions → no click lookup", async () => {
  jest.mocked(prisma.session.findMany).mockResolvedValue([] as never);
  const queues = await getOperationsQueues("academy-1", now);
  expect(queues.lateUnstarted).toEqual([]);
  expect(prisma.sessionJoinClick.findMany).not.toHaveBeenCalled();
});
