/**
 * Batch 5 B5-01 (owner Q4; integrity corrections 2026-12-08 §4): append-only session history. Events are
 * written inside the caller's transaction with no "not applied yet" skip (fail-closed), before/after/refs
 * accept only allowlisted keys holding plain values, and the Supervisor view is built field by field.
 * Tenant, actor and role checks are database triggers, verified on the isolated database, not here.
 */
import { recordSessionEvent, SessionEventFieldError, toSupervisorEvent } from "../lib/sessions/events";

const txWith = () => ({ sessionEvent: { create: jest.fn().mockResolvedValue({}) } });

describe("recordSessionEvent", () => {
  test("writes a USER event with its actor inside the caller's transaction", async () => {
    const tx = txWith();
    await recordSessionEvent(tx as never, {
      academyId: "a1",
      sessionId: "s1",
      eventType: "RESCHEDULED",
      actor: { userId: "u1", role: "SUPERVISOR" },
      before: { scheduledStart: "2026-12-10T10:00:00.000Z" },
      after: { scheduledStart: "2026-12-11T10:00:00.000Z" },
      reason: "Family request",
    });
    expect(tx.sessionEvent.create).toHaveBeenCalledWith({
      data: {
        academyId: "a1",
        sessionId: "s1",
        eventType: "RESCHEDULED",
        origin: "USER",
        actorUserId: "u1",
        actorRole: "SUPERVISOR",
        before: { scheduledStart: "2026-12-10T10:00:00.000Z" },
        after: { scheduledStart: "2026-12-11T10:00:00.000Z" },
        reason: "Family request",
        refs: undefined,
        financial: undefined,
      },
    });
  });

  test("writes a SYSTEM event without an actor", async () => {
    const tx = txWith();
    await recordSessionEvent(tx as never, { academyId: "a1", sessionId: "s1", eventType: "AUTO_MISSED", actor: "SYSTEM" });
    expect(tx.sessionEvent.create.mock.calls[0][0].data).toMatchObject({ origin: "SYSTEM", actorUserId: null, actorRole: null });
  });

  test.each([
    ["before", { amountMinor: 5000 }],
    ["refs", { currency: "EGP" }],
    ["after", { zoomJoinUrl: "https://zoom.us/j/1" }],
    ["after", { teacherId: { hourlyRate: 1 } }],
    ["after", { studentId: ["st1"] }],
    ["refs", ["reportId"]],
  ])("refuses %s %j: unknown key, nested value or not a flat object", async (field, value) => {
    const tx = txWith();
    await expect(
      recordSessionEvent(tx as never, { academyId: "a1", sessionId: "s1", eventType: "CREDIT_SETTLED", actor: "SYSTEM", [field]: value } as never),
    ).rejects.toBeInstanceOf(SessionEventFieldError);
    expect(tx.sessionEvent.create).not.toHaveBeenCalled();
  });

  test("refuses an unknown event type", async () => {
    const tx = txWith();
    await expect(
      recordSessionEvent(tx as never, { academyId: "a1", sessionId: "s1", eventType: "REFUNDED", actor: "SYSTEM" } as never),
    ).rejects.toBeInstanceOf(SessionEventFieldError);
  });

  test("keeps amounts only in the financial column", async () => {
    const tx = txWith();
    await recordSessionEvent(tx as never, {
      academyId: "a1",
      sessionId: "s1",
      eventType: "PAYROLL_SETTLED",
      actor: "SYSTEM",
      refs: { payrollLedgerId: "p1" },
      financial: { amountMinor: 12000, currency: "EGP" },
    });
    expect(tx.sessionEvent.create.mock.calls[0][0].data.financial).toEqual({ amountMinor: 12000, currency: "EGP" });
  });

  test("fails closed: a missing table rolls the caller's change back instead of skipping the event", async () => {
    const tx = { sessionEvent: { create: jest.fn().mockRejectedValue(new Error('relation "session_events" does not exist')) } };
    await expect(
      recordSessionEvent(tx as never, { academyId: "a1", sessionId: "s1", eventType: "CREATED", actor: "SYSTEM" }),
    ).rejects.toThrow("session_events");
  });
});

describe("toSupervisorEvent", () => {
  const base = {
    id: "e1",
    origin: "SYSTEM",
    actorUserId: null,
    actorRole: null,
    before: null,
    after: { reservationStatus: "CONSUMED" },
    reason: null,
    refs: { reportId: "r1" },
    financial: { amountMinor: 12000, currency: "EGP" },
    createdAt: new Date("2026-12-08T10:00:00Z"),
  };

  test("never returns the financial column, even for an operational event", () => {
    const view = toSupervisorEvent({ ...base, eventType: "CREDIT_SETTLED" });
    expect(view).not.toHaveProperty("financial");
    expect(view).toMatchObject({ id: "e1", eventType: "CREDIT_SETTLED", refs: { reportId: "r1" } });
  });

  test("hides the reason of a settlement event", () => {
    expect(toSupervisorEvent({ ...base, eventType: "CREDIT_SETTLED", reason: "Admin adjusted 300 EGP" })?.reason).toBeNull();
  });

  test("leaves teacher-pay events out entirely", () => {
    expect(toSupervisorEvent({ ...base, eventType: "PAYROLL_SETTLED" })).toBeNull();
  });

  test("does not pass through columns it does not know", () => {
    const view = toSupervisorEvent({ ...base, eventType: "RESCHEDULED", secretColumn: "x" } as never);
    expect(view).not.toHaveProperty("secretColumn");
  });
});
