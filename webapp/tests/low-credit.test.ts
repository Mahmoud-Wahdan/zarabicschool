/**
 * Batch 5 B5-09 (owner Q8): one low-credit notice per episode when AVAILABLE BOOKABLE lessons fall to 2 or
 * fewer, to the guardian or the self-paying adult student; re-armed when a top-up raises them above 2.
 * Prisma is mocked: this pins the logic, not database behaviour.
 */
import { refreshLowCreditState } from "../lib/credits/low-credit";

const now = new Date("2026-12-10T10:00:00Z");

function db(options: { notifiedAt: Date | null; balances: { delta: number; reserved: number }[]; guardian?: boolean; adult?: boolean }) {
  return {
    student: {
      findFirst: jest.fn().mockResolvedValue({
        lowCreditNotifiedAt: options.notifiedAt,
        isAdult: options.adult ?? false,
        userId: "student-user",
        user: { isActive: true },
        guardian: options.guardian === false ? null : { userId: "guardian-user", user: { isActive: true } },
        _count: { subscriptions: 1 },
      }),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    subscription: {
      findMany: jest.fn().mockResolvedValue(
        options.balances.map((item) => ({
          ledgerEntries: [{ sessionsDelta: item.delta }],
          reservations: Array.from({ length: item.reserved }, (_, index) => ({ id: `r${index}` })),
        })),
      ),
    },
    notificationJob: { createMany: jest.fn() },
  };
}

test("falling to 2 bookable lessons notifies the guardian once and opens the episode", async () => {
  const client = db({ notifiedAt: null, balances: [{ delta: 5, reserved: 3 }] });
  await refreshLowCreditState(client as never, "a1", "st1", now);
  expect(client.student.updateMany).toHaveBeenCalledWith({ where: { id: "st1", lowCreditNotifiedAt: null }, data: { lowCreditNotifiedAt: now } });
  expect(client.notificationJob.createMany.mock.calls[0][0].data[0]).toMatchObject({
    recipientUserId: "guardian-user",
    kind: "LOW_CREDIT",
    payload: { studentId: "st1", available: 2, path: "/guardian/invoices" },
  });
});

test("held (reserved) makeup lessons are not bookable", async () => {
  const client = db({ notifiedAt: null, balances: [{ delta: 4, reserved: 2 }] });
  await refreshLowCreditState(client as never, "a1", "st1", now);
  expect(client.notificationJob.createMany.mock.calls[0][0].data[0].payload.available).toBe(2);
});

test("an open episode never notifies again", async () => {
  const client = db({ notifiedAt: new Date("2026-12-01T00:00:00Z"), balances: [{ delta: 1, reserved: 0 }] });
  await refreshLowCreditState(client as never, "a1", "st1", now);
  expect(client.notificationJob.createMany).not.toHaveBeenCalled();
});

test("a top-up above 2 re-arms the episode", async () => {
  const client = db({ notifiedAt: new Date("2026-12-01T00:00:00Z"), balances: [{ delta: 10, reserved: 1 }] });
  await refreshLowCreditState(client as never, "a1", "st1", now);
  expect(client.student.update).toHaveBeenCalledWith({ where: { id: "st1" }, data: { lowCreditNotifiedAt: null } });
  expect(client.notificationJob.createMany).not.toHaveBeenCalled();
});

test("a self-paying adult without a guardian is the payer", async () => {
  const client = db({ notifiedAt: null, balances: [{ delta: 1, reserved: 0 }], guardian: false, adult: true });
  await refreshLowCreditState(client as never, "a1", "st1", now);
  expect(client.notificationJob.createMany.mock.calls[0][0].data[0]).toMatchObject({ recipientUserId: "student-user", payload: { path: "/student/invoices" } });
});
