/**
 * Rescheduling and already-sent notices (owner directive 2026-12-06 §2/§5): a reminder or
 * start notice that went out for the OLD time cannot be recalled, so each CURRENT
 * participant who got one receives a new one for the new time. Sent rows stay as history.
 * A second reschedule replaces (does not add to) the pending re-sent notice.
 */
import { regenerateSentSessionNotices, SESSION_REMINDER_LEAD_MINUTES } from "../lib/notifications/session-jobs";

const newStart = new Date("2026-12-10T15:00:00Z");
const now = new Date("2026-12-06T10:00:00Z");
const roster = {
  teacher: { userId: "teacher" },
  students: [{ student: { userId: "u1", guardian: { userId: "g1" } } }],
};

function txWith(sent: { recipientUserId: string; kind: string }[], session: unknown = roster) {
  return {
    session: { findUnique: jest.fn().mockResolvedValue(session) },
    notificationJob: {
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      findMany: jest.fn().mockResolvedValue(sent),
      createMany: jest.fn().mockResolvedValue({ count: sent.length }),
    },
  };
}

test("re-queues sent reminder and start notices for the new time with versioned keys", async () => {
  const tx = txWith([
    { recipientUserId: "u1", kind: "SESSION_REMINDER" },
    { recipientUserId: "u1", kind: "SESSION_START" },
  ]);
  await regenerateSentSessionNotices(tx as never, { academyId: "a1", sessionId: "s1", newStart, now });
  expect(tx.notificationJob.createMany).toHaveBeenCalledWith({
    data: [
      {
        academyId: "a1", sessionId: "s1", recipientUserId: "u1", kind: "SESSION_REMINDER",
        dedupKey: `SESSION_REMINDER:s1:u1:v${newStart.getTime()}`,
        scheduledFor: new Date(newStart.getTime() - SESSION_REMINDER_LEAD_MINUTES * 60_000),
      },
      {
        academyId: "a1", sessionId: "s1", recipientUserId: "u1", kind: "SESSION_START",
        dedupKey: `SESSION_START:s1:u1:v${newStart.getTime()}`,
        scheduledFor: newStart,
      },
    ],
    skipDuplicates: true,
  });
});

test("a second reschedule cancels the pending re-sent notice before queuing the new one", async () => {
  const tx = txWith([{ recipientUserId: "u1", kind: "SESSION_REMINDER" }]);
  await regenerateSentSessionNotices(tx as never, { academyId: "a1", sessionId: "s1", newStart, now });
  expect(tx.notificationJob.updateMany).toHaveBeenCalledWith({
    where: { sessionId: "s1", kind: { in: ["SESSION_REMINDER", "SESSION_START"] }, status: "PENDING", dedupKey: { contains: ":v" } },
    data: { status: "CANCELLED", lastError: "Superseded by a later reschedule." },
  });
  expect(tx.notificationJob.updateMany.mock.invocationCallOrder[0]).toBeLessThan(tx.notificationJob.createMany.mock.invocationCallOrder[0]);
});

test("people no longer on the session get nothing", async () => {
  const tx = txWith([
    { recipientUserId: "removed-student", kind: "SESSION_REMINDER" },
    { recipientUserId: "g1", kind: "SESSION_REMINDER" },
  ]);
  await regenerateSentSessionNotices(tx as never, { academyId: "a1", sessionId: "s1", newStart, now });
  const data = tx.notificationJob.createMany.mock.calls[0][0].data as { recipientUserId: string }[];
  expect(data.map((row) => row.recipientUserId)).toEqual(["g1"]);
});

test("a reminder whose new lead time has passed is due now, not in the past", async () => {
  const soon = new Date(now.getTime() + 30 * 60_000);
  const tx = txWith([{ recipientUserId: "u1", kind: "SESSION_REMINDER" }]);
  await regenerateSentSessionNotices(tx as never, { academyId: "a1", sessionId: "s1", newStart: soon, now });
  expect(tx.notificationJob.createMany.mock.calls[0][0].data[0].scheduledFor).toEqual(now);
});

test("nothing is queued when nothing was sent or the new time has passed", async () => {
  const none = txWith([]);
  await regenerateSentSessionNotices(none as never, { academyId: "a1", sessionId: "s1", newStart, now });
  expect(none.notificationJob.createMany).not.toHaveBeenCalled();
  const past = txWith([{ recipientUserId: "u1", kind: "SESSION_REMINDER" }]);
  await regenerateSentSessionNotices(past as never, { academyId: "a1", sessionId: "s1", newStart: new Date(now.getTime() - 1), now });
  expect(past.notificationJob.findMany).not.toHaveBeenCalled();
});
