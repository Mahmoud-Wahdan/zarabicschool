/**
 * Batch 5 B5-02 (owner Q5, R07): a session may be rescheduled up to one calendar month after its ORIGINAL
 * scheduled date, counted in the academy time zone. Repeats never extend the window; an Admin may go past
 * it with a reason, a Supervisor may not.
 */
import { evaluateRescheduleWindow, rescheduleWindowEnd, rescheduleWindowLastDay } from "../lib/scheduling/reschedule-window";

const CAIRO = "Africa/Cairo";
const LONDON = "Europe/London";

describe("rescheduleWindowLastDay", () => {
  test("same day of the next month in the academy zone", () => {
    expect(rescheduleWindowLastDay(new Date("2026-12-15T08:00:00Z"), CAIRO)).toBe("2027-01-15");
  });

  test("month end clamps to the last day of the shorter month", () => {
    expect(rescheduleWindowLastDay(new Date("2027-01-31T10:00:00Z"), CAIRO)).toBe("2027-02-28");
    expect(rescheduleWindowLastDay(new Date("2028-01-31T10:00:00Z"), CAIRO)).toBe("2028-02-29");
    expect(rescheduleWindowLastDay(new Date("2027-03-31T10:00:00Z"), CAIRO)).toBe("2027-04-30");
  });

  test("December rolls into January of the next year", () => {
    expect(rescheduleWindowLastDay(new Date("2026-12-31T10:00:00Z"), CAIRO)).toBe("2027-01-31");
  });

  test("the original date is the academy's local date, not the UTC date", () => {
    // 23:30 UTC on Jan 31 is already Feb 1 in Cairo (UTC+2).
    expect(rescheduleWindowLastDay(new Date("2027-01-31T23:30:00Z"), CAIRO)).toBe("2027-03-01");
  });
});

describe("rescheduleWindowEnd", () => {
  test("is the academy-local midnight after the last allowed day", () => {
    // Cairo is UTC+2 in January.
    expect(rescheduleWindowEnd(new Date("2026-12-15T08:00:00Z"), CAIRO)).toEqual(new Date("2027-01-15T22:00:00Z"));
  });

  test("follows the DST offset of the last day, not the original's", () => {
    // Original in London winter (UTC+0); last day 2027-04-10 is in summer time (UTC+1).
    expect(rescheduleWindowEnd(new Date("2027-03-10T09:00:00Z"), LONDON)).toEqual(new Date("2027-04-10T23:00:00Z"));
  });
});

describe("evaluateRescheduleWindow", () => {
  const originalStart = new Date("2026-12-15T08:00:00Z");
  const base = { originalStart, timeZone: CAIRO };

  test("inside the window: allowed for Admin and Supervisor without a reason", () => {
    const newStart = new Date("2027-01-15T21:59:00Z"); // 23:59 Cairo on the last day
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "SUPERVISOR" })).toEqual({
      ok: true,
      deadline: new Date("2027-01-15T22:00:00Z"),
      overridden: false,
    });
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "ADMIN" })).toMatchObject({ ok: true, overridden: false });
  });

  test("moving earlier than the original is not limited by the window", () => {
    expect(evaluateRescheduleWindow({ ...base, newStart: new Date("2026-12-01T08:00:00Z"), role: "SUPERVISOR" })).toMatchObject({ ok: true });
  });

  test("past the window: a Supervisor is refused even with a reason", () => {
    const newStart = new Date("2027-01-15T22:00:00Z"); // 00:00 Cairo the day after
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "SUPERVISOR", overrideReason: "family travel" })).toEqual({
      ok: false,
      code: "RESCHEDULE_WINDOW_EXCEEDED",
      deadline: new Date("2027-01-15T22:00:00Z"),
    });
  });

  test("past the window: an Admin needs a reason", () => {
    const newStart = new Date("2027-02-01T08:00:00Z");
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "ADMIN" })).toMatchObject({ ok: false, code: "RESCHEDULE_OVERRIDE_REASON_REQUIRED" });
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "ADMIN", overrideReason: "   " })).toMatchObject({ ok: false, code: "RESCHEDULE_OVERRIDE_REASON_REQUIRED" });
    expect(evaluateRescheduleWindow({ ...base, newStart, role: "ADMIN", overrideReason: "teacher illness" })).toEqual({
      ok: true,
      deadline: new Date("2027-01-15T22:00:00Z"),
      overridden: true,
    });
  });

  test("a repeat reschedule is measured from the original, not the latest date", () => {
    // Already moved to Jan 10; moving again to Jan 20 is past the original's window.
    expect(evaluateRescheduleWindow({ ...base, newStart: new Date("2027-01-20T08:00:00Z"), role: "SUPERVISOR" })).toMatchObject({
      ok: false,
      code: "RESCHEDULE_WINDOW_EXCEEDED",
    });
  });
});
