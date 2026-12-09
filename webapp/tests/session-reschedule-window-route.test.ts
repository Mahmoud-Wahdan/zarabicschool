/**
 * Batch 5 B5-02 (owner Q5) through PATCH /api/sessions/[id]: the first move stores the original start,
 * a repeat is measured from it, a Supervisor cannot pass the window and an Admin needs a reason.
 * Prisma is fully mocked: no database is touched.
 */
jest.mock("server-only", () => ({}));
jest.mock("../lib/dal", () => ({ requireApiRoles: jest.fn() }));
jest.mock("../lib/request", () => ({
  ...jest.requireActual("../lib/request"),
  requireSameOrigin: () => null,
}));
jest.mock("../lib/notifications/session-jobs", () => ({
  enqueueSessionJobs: jest.fn(),
  regenerateSentSessionNotices: jest.fn(),
}));
jest.mock("../lib/scheduling/checks", () => ({
  ...jest.requireActual("../lib/scheduling/checks"),
  assertTeacherFree: jest.fn(),
}));
jest.mock("../lib/prisma", () => ({ prisma: { session: { findFirst: jest.fn() }, $transaction: jest.fn() } }));

import { PATCH } from "../app/api/sessions/[id]/route";
import { requireApiRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const current = {
  id: SESSION_ID,
  teacherId: "t1",
  subjectId: "sub1",
  status: "SCHEDULED",
  scheduledStart: new Date("2027-01-10T08:00:00Z"),
  scheduledEnd: new Date("2027-01-10T09:00:00Z"),
  zoomJoinUrl: "https://zoom.us/j/1",
  zoomHostUrl: null,
};

function setup(role: "ADMIN" | "SUPERVISOR", stored: { originalScheduledStart: Date | null; firstEventStart?: string }) {
  jest.mocked(requireApiRoles).mockResolvedValue({ user: { id: "u1", role, academyId: "a1" }, error: null } as never);
  jest.mocked(prisma.session.findFirst).mockResolvedValue(current as never);
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    session: {
      findUnique: jest.fn().mockImplementation(({ select }: { select: Record<string, boolean> }) =>
        select.originalScheduledStart ? { ...current, originalScheduledStart: stored.originalScheduledStart } : { status: "SCHEDULED" }),
      update: jest.fn().mockResolvedValue({ id: SESSION_ID }),
    },
    report: { count: jest.fn().mockResolvedValue(0) },
    sessionEvent: {
      findFirst: jest.fn().mockResolvedValue(stored.firstEventStart ? { before: { scheduledStart: stored.firstEventStart } } : null),
      create: jest.fn(),
    },
    academySetting: { findUnique: jest.fn().mockResolvedValue({ value: "Africa/Cairo" }) },
    trialSession: { findMany: jest.fn().mockResolvedValue([]) },
    notificationJob: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
  };
  jest.mocked(prisma.$transaction).mockImplementation(((callback: (client: typeof tx) => unknown) => callback(tx)) as never);
  return tx;
}

function patch(body: Record<string, unknown>) {
  return PATCH(
    new Request(`http://localhost/api/sessions/${SESSION_ID}`, { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id: SESSION_ID }) },
  );
}

const move = (start: string, end: string, extra: Record<string, unknown> = {}) => patch({ scheduledStart: start, scheduledEnd: end, ...extra });

beforeEach(() => jest.clearAllMocks());

test("the first move stores the current start as the original and records the window", async () => {
  const tx = setup("SUPERVISOR", { originalScheduledStart: null });
  const response = await move("2027-01-20T08:00:00.000Z", "2027-01-20T09:00:00.000Z");
  expect(response.status).toBe(200);
  expect(tx.session.update.mock.calls[0][0].data.originalScheduledStart).toEqual(current.scheduledStart);
  expect(tx.session.update.mock.calls[0][0].data).not.toHaveProperty("rescheduleOverrideReason");
  expect(tx.sessionEvent.create.mock.calls[0][0].data.after).toMatchObject({
    originalScheduledStart: "2027-01-10T08:00:00.000Z",
    rescheduleDeadline: "2027-02-10T22:00:00.000Z",
    deadlineOverridden: false,
  });
});

test("a repeat move keeps the stored original and is measured from it", async () => {
  const tx = setup("SUPERVISOR", { originalScheduledStart: new Date("2026-12-20T08:00:00Z") });
  const response = await move("2027-01-21T08:00:00.000Z", "2027-01-21T09:00:00.000Z");
  expect(response.status).toBe(409);
  expect((await response.json()).error.code).toBe("RESCHEDULE_WINDOW_EXCEEDED");
  expect(tx.session.update).not.toHaveBeenCalled();
});

test("a session moved before the column existed is anchored at its earliest recorded start", async () => {
  const tx = setup("SUPERVISOR", { originalScheduledStart: null, firstEventStart: "2026-12-01T08:00:00.000Z" });
  const response = await move("2027-01-20T08:00:00.000Z", "2027-01-20T09:00:00.000Z");
  expect(response.status).toBe(409);
  expect(tx.session.update).not.toHaveBeenCalled();
});

test("an Admin passes the window only with a reason, which is recorded", async () => {
  setup("ADMIN", { originalScheduledStart: null });
  const refused = await move("2027-03-01T08:00:00.000Z", "2027-03-01T09:00:00.000Z");
  expect(refused.status).toBe(409);
  expect((await refused.json()).error.code).toBe("RESCHEDULE_OVERRIDE_REASON_REQUIRED");

  const tx = setup("ADMIN", { originalScheduledStart: null });
  const allowed = await move("2027-03-01T08:00:00.000Z", "2027-03-01T09:00:00.000Z", { rescheduleOverrideReason: "teacher illness" });
  expect(allowed.status).toBe(200);
  expect(tx.sessionEvent.create.mock.calls[0][0].data).toMatchObject({
    eventType: "RESCHEDULED",
    reason: "teacher illness",
    after: { deadlineOverridden: true },
  });
});

test("changing only the end time is not a reschedule of the date and needs no window", async () => {
  const tx = setup("SUPERVISOR", { originalScheduledStart: new Date("2026-11-01T08:00:00Z") });
  const response = await patch({ scheduledEnd: "2027-01-10T09:30:00.000Z" });
  expect(response.status).toBe(200);
  expect(tx.academySetting.findUnique).not.toHaveBeenCalled();
  expect(tx.session.update.mock.calls[0][0].data.originalScheduledStart).toBeUndefined();
});
