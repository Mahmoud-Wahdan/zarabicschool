import type { SessionEventInput } from "./events";

type Schedule = { scheduledStart: Date; scheduledEnd: Date; teacherId: string; subjectId: string };

export type SessionUpdateChange = {
  academyId: string;
  sessionId: string;
  actor: { userId: string; role: string };
  existing: Schedule;
  next: Schedule;
  cancelled: boolean;
  cancellationReason?: string | null;
  assignmentOverrideReason?: string | null;
  /** B5-02: present when the start moved; the window it was checked against and any Admin override. */
  rescheduleWindow?: { originalScheduledStart: Date; deadline: Date; overridden: boolean; overrideReason?: string | null };
  joinUrlChanged: boolean;
  hostUrlChanged: boolean;
};

const snapshot = (schedule: Schedule) => ({
  scheduledStart: schedule.scheduledStart.toISOString(),
  scheduledEnd: schedule.scheduledEnd.toISOString(),
  teacherId: schedule.teacherId,
  subjectId: schedule.subjectId,
});

const scheduleChanged = (a: Schedule, b: Schedule) =>
  a.scheduledStart.getTime() !== b.scheduledStart.getTime() ||
  a.scheduledEnd.getTime() !== b.scheduledEnd.getTime() ||
  a.teacherId !== b.teacherId ||
  a.subjectId !== b.subjectId;

/**
 * The session events one staff update writes (Batch 5 B5-01). A cancellation is recorded (with any link change made alongside it); otherwise a
 * time or teacher/subject change is one RESCHEDULED with both snapshots; a Zoom link change names
 * the link kinds only, never their values.
 */
export function sessionUpdateEvents(change: SessionUpdateChange): SessionEventInput[] {
  const common = { academyId: change.academyId, sessionId: change.sessionId, actor: change.actor };
  const events: SessionEventInput[] = [];
  if (change.cancelled) {
    events.push({ ...common, eventType: "CANCELLED", reason: change.cancellationReason ?? undefined });
  } else if (scheduleChanged(change.existing, change.next)) {
    const window = change.rescheduleWindow;
    const reasons = [window?.overridden ? window.overrideReason : null, change.assignmentOverrideReason].filter((reason): reason is string => !!reason);
    events.push({
      ...common,
      eventType: "RESCHEDULED",
      before: snapshot(change.existing),
      after: {
        ...snapshot(change.next),
        ...(window
          ? {
              originalScheduledStart: window.originalScheduledStart.toISOString(),
              rescheduleDeadline: window.deadline.toISOString(),
              deadlineOverridden: window.overridden,
            }
          : {}),
      },
      reason: reasons.length ? reasons.join(" | ") : undefined,
    });
  }
  if (change.joinUrlChanged || change.hostUrlChanged) {
    events.push({
      ...common,
      eventType: "ZOOM_LINK_CHANGED",
      after: { joinUrlChanged: change.joinUrlChanged, hostUrlChanged: change.hostUrlChanged },
    });
  }
  return events;
}
