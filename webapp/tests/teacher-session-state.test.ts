/**
 * One state per teacher session (teacher audit T-005, T-031): the dashboard's Today list and
 * the schedule card show the same honest state and offer one action for it. Display only;
 * the session's stored status and every attendance or pay rule are untouched.
 */
import { teacherSessionState } from "../lib/sessions/session-state";

const start = new Date("2026-12-09T18:00:00Z");
const end = new Date("2026-12-09T18:30:00Z");
const at = (iso: string) => new Date(iso);
const base = { scheduledStart: start, scheduledEnd: end, status: "SCHEDULED" as const };

describe("teacherSessionState", () => {
  test("before the join window: upcoming", () => {
    expect(teacherSessionState(base, at("2026-12-09T17:00:00Z"), 30, { done: 0, total: 1 })).toBe("upcoming");
  });

  test("inside the window before the start: joinable", () => {
    expect(teacherSessionState(base, at("2026-12-09T17:45:00Z"), 30, { done: 0, total: 1 })).toBe("joinable");
  });

  test("between start and end: live", () => {
    expect(teacherSessionState(base, at("2026-12-09T18:10:00Z"), 30, { done: 0, total: 1 })).toBe("live");
  });

  test("ended with a report still to write: needsReport (never 'scheduled')", () => {
    expect(teacherSessionState(base, at("2026-12-09T19:00:00Z"), 30, { done: 0, total: 1 })).toBe("needsReport");
  });

  test("ended with every report sent: submitted", () => {
    expect(teacherSessionState(base, at("2026-12-09T19:00:00Z"), 30, { done: 1, total: 1 })).toBe("submitted");
  });

  test("completed, missed and cancelled follow the stored status", () => {
    const later = at("2026-12-10T00:00:00Z");
    expect(teacherSessionState({ ...base, status: "COMPLETED" }, later, 30, { done: 1, total: 1 })).toBe("done");
    expect(teacherSessionState({ ...base, status: "COMPLETED" }, later, 30, { done: 0, total: 1 })).toBe("needsReport");
    expect(teacherSessionState({ ...base, status: "MISSED" }, later, 30, { done: 0, total: 1 })).toBe("missed");
    expect(teacherSessionState({ ...base, status: "CANCELLED" }, later, 30, { done: 0, total: 1 })).toBe("cancelled");
  });
});
