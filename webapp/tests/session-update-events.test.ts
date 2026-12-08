/**
 * Batch 5 B5-01: the events a staff session update writes (PATCH /api/sessions/[id]). Links are
 * recorded by kind only — never the URL — like the existing link audit.
 */
import { sessionUpdateEvents } from "../lib/sessions/update-events";

jest.mock("server-only", () => ({}));

const base = {
  academyId: "a1",
  sessionId: "s1",
  actor: { userId: "u1", role: "ADMIN" },
  existing: {
    scheduledStart: new Date("2026-12-10T10:00:00Z"),
    scheduledEnd: new Date("2026-12-10T11:00:00Z"),
    teacherId: "t1",
    subjectId: "sub1",
  },
  next: {
    scheduledStart: new Date("2026-12-10T10:00:00Z"),
    scheduledEnd: new Date("2026-12-10T11:00:00Z"),
    teacherId: "t1",
    subjectId: "sub1",
  },
  cancelled: false,
  joinUrlChanged: false,
  hostUrlChanged: false,
};

test("a time change records RESCHEDULED with the old and new times", () => {
  const events = sessionUpdateEvents({
    ...base,
    next: { ...base.next, scheduledStart: new Date("2026-12-11T10:00:00Z"), scheduledEnd: new Date("2026-12-11T11:00:00Z") },
  });
  expect(events).toEqual([
    {
      academyId: "a1",
      sessionId: "s1",
      eventType: "RESCHEDULED",
      actor: { userId: "u1", role: "ADMIN" },
      before: { scheduledStart: "2026-12-10T10:00:00.000Z", scheduledEnd: "2026-12-10T11:00:00.000Z", teacherId: "t1", subjectId: "sub1" },
      after: { scheduledStart: "2026-12-11T10:00:00.000Z", scheduledEnd: "2026-12-11T11:00:00.000Z", teacherId: "t1", subjectId: "sub1" },
      reason: undefined,
    },
  ]);
});

test("a teacher reassignment records RESCHEDULED with the override reason", () => {
  const [event] = sessionUpdateEvents({ ...base, next: { ...base.next, teacherId: "t2" }, assignmentOverrideReason: "Cover" });
  expect(event).toMatchObject({ eventType: "RESCHEDULED", after: { teacherId: "t2" }, reason: "Cover" });
});

test("a cancellation that also changes a link records both", () => {
  expect(sessionUpdateEvents({ ...base, cancelled: true, cancellationReason: "Holiday", hostUrlChanged: true }).map((e) => e.eventType)).toEqual([
    "CANCELLED",
    "ZOOM_LINK_CHANGED",
  ]);
});

test("a cancellation records CANCELLED with its reason and nothing else", () => {
  expect(sessionUpdateEvents({ ...base, cancelled: true, cancellationReason: "Holiday" })).toEqual([
    { academyId: "a1", sessionId: "s1", eventType: "CANCELLED", actor: base.actor, reason: "Holiday" },
  ]);
});

test("a link change records which links changed, never their values", () => {
  expect(sessionUpdateEvents({ ...base, joinUrlChanged: true, hostUrlChanged: false })).toEqual([
    { academyId: "a1", sessionId: "s1", eventType: "ZOOM_LINK_CHANGED", actor: base.actor, after: { joinUrlChanged: true, hostUrlChanged: false } },
  ]);
});

test("an update that changes nothing recorded produces no event", () => {
  expect(sessionUpdateEvents(base)).toEqual([]);
});
