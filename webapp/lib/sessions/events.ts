import type { Prisma } from "../../generated/prisma/client";

/**
 * Append-only session history (Batch 5 B5-01, owner Q4). Each lifecycle change records one event in
 * the SAME transaction as the change, so history and state commit or roll back together. The
 * session_events_append_only trigger rejects UPDATE/DELETE/TRUNCATE: a correction is a new event with its
 * own actor and reason. The session_events_same_academy trigger rejects an event whose session, actor or
 * actor role does not belong to the event's academy.
 *
 * Fail-closed (owner directive 2026-12-08 §4.5): there is no "table not applied yet" skip. If
 * session_events is missing the insert fails and the caller's transaction rolls back, so a state change
 * can never commit without its history. Release order: apply the migration, then deploy this code.
 *
 * Money never travels in before/after/refs: those are flat objects whose keys must be on FIELD_ALLOWLIST
 * and whose values are plain scalars. Amounts go only in `financial`, which no Supervisor view returns.
 */
export const SESSION_EVENT_TYPES = [
  "CREATED",
  "RESCHEDULED",
  "CANCELLED",
  "ZOOM_LINK_CHANGED",
  "ATTENDANCE_RECORDED",
  "ATTENDANCE_CORRECTED",
  "AUTO_MISSED",
  "MARKED_MISSED",
  "MISSED_RECONCILED",
  "MAKEUP_LINKED",
  "REPORT_SUBMITTED",
  "REPORT_REJECTED",
  "REPORT_APPROVED",
  "REPORT_REOPENED",
  "CREDIT_SETTLED",
  "PAYROLL_SETTLED",
  "NOTIFICATION_STATUS",
] as const;

export type SessionEventType = (typeof SESSION_EVENT_TYPES)[number];

export type SessionEventActor = { userId: string; role: string } | "SYSTEM";

type EventScalar = string | number | boolean | null;
export type SessionEventFields = Record<string, EventScalar>;

export type SessionEventInput = {
  academyId: string;
  sessionId: string;
  eventType: SessionEventType;
  actor: SessionEventActor;
  before?: SessionEventFields;
  after?: SessionEventFields;
  reason?: string;
  refs?: SessionEventFields;
  /** Admin-only amounts (minor units, currency). Never returned to a Supervisor. */
  financial?: Prisma.InputJsonValue;
};

/**
 * Every key an event may carry in before/after/refs. A new lifecycle task adds its keys here, which keeps
 * each addition reviewable; no key names an amount, a rate, a balance or a URL.
 */
const FIELD_ALLOWLIST = new Set([
  // schedule
  "scheduledStart", "scheduledEnd", "timezone", "teacherId", "subjectId", "status",
  "recurrenceSeriesId", "recurrenceWeekIndex", "sessionRequestId",
  "originalScheduledStart", "rescheduleDeadline", "deadlineOverridden",
  // links: whether they changed, never their value
  "joinUrlChanged", "hostUrlChanged",
  // attendance
  "teacherAttendance", "studentAttendance", "evidence",
  // reports
  "reportId", "reportStatus", "reportVersion", "reportDeadline",
  // makeup and settlement references (ids and counts of lessons, never money)
  "studentId", "originalSessionId", "makeupSessionId", "reservationId", "reservationStatus",
  "subscriptionLedgerId", "payrollLedgerId", "lessonsDelta",
  // notifications
  "notificationJobId", "notificationKind", "notificationStatus",
]);

export const SESSION_EVENT_REASON_MAX = 1000;

export class SessionEventFieldError extends Error {
  constructor(field: string, detail: string) {
    super(`Session event ${field}: ${detail}. Amounts belong in "financial"; other keys must be on the allowlist.`);
    this.name = "SessionEventFieldError";
  }
}

function assertFields(field: string, value: unknown): void {
  if (value === undefined) return;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new SessionEventFieldError(field, "must be a flat object");
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!FIELD_ALLOWLIST.has(key)) throw new SessionEventFieldError(field, `key "${key}" is not allowed`);
    if (entry !== null && !["string", "number", "boolean"].includes(typeof entry)) {
      throw new SessionEventFieldError(field, `key "${key}" must hold a plain value`);
    }
  }
}

/** Record one session lifecycle event inside the caller's transaction. Throws instead of writing a bad event. */
export async function recordSessionEvent(tx: Prisma.TransactionClient, input: SessionEventInput): Promise<void> {
  if (!SESSION_EVENT_TYPES.includes(input.eventType)) {
    throw new SessionEventFieldError("eventType", `"${input.eventType}" is not a session event type`);
  }
  assertFields("before", input.before);
  assertFields("after", input.after);
  assertFields("refs", input.refs);
  const user = input.actor === "SYSTEM" ? null : input.actor;
  await tx.sessionEvent.create({
    data: {
      academyId: input.academyId,
      sessionId: input.sessionId,
      eventType: input.eventType,
      origin: user ? "USER" : "SYSTEM",
      actorUserId: user?.userId ?? null,
      actorRole: user?.role ?? null,
      before: input.before,
      after: input.after,
      reason: input.reason?.slice(0, SESSION_EVENT_REASON_MAX),
      refs: input.refs,
      financial: input.financial,
    },
  });
}

/** Teacher pay is Teacher/Admin information: the Supervisor history leaves these events out entirely. */
const SUPERVISOR_HIDDEN_TYPES = new Set<string>(["PAYROLL_SETTLED"]);
/** Settlement reasons may be written by an Admin about money: the Supervisor sees the event, not its reason. */
const SUPERVISOR_NO_REASON_TYPES = new Set<string>(["CREDIT_SETTLED"]);

export type StoredSessionEvent = {
  id: string;
  eventType: string;
  origin: string;
  actorUserId: string | null;
  actorRole: string | null;
  before: unknown;
  after: unknown;
  reason: string | null;
  refs: unknown;
  financial?: unknown;
  createdAt: Date;
};

export type SupervisorSessionEvent = Omit<StoredSessionEvent, "financial">;

/**
 * The Supervisor's view of an event, built field by field (never by spreading the stored row), so a column
 * added later is not exposed by accident. `financial` is never read; teacher-pay events are dropped.
 */
export function toSupervisorEvent(event: StoredSessionEvent): SupervisorSessionEvent | null {
  if (SUPERVISOR_HIDDEN_TYPES.has(event.eventType)) return null;
  return {
    id: event.id,
    eventType: event.eventType,
    origin: event.origin,
    actorUserId: event.actorUserId,
    actorRole: event.actorRole,
    before: event.before,
    after: event.after,
    reason: SUPERVISOR_NO_REASON_TYPES.has(event.eventType) ? null : event.reason,
    refs: event.refs,
    createdAt: event.createdAt,
  };
}
