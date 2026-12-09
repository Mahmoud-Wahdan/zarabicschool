import { SESSION_REPORT_WINDOW_MS } from "../reports/deadlines";

/**
 * Conceptual lifecycle states for role surfaces (Batch 5 directive §8). Derived from existing stored states
 * (session status and missed source, teacher attendance, roster attendance, report status, reopening
 * requests, makeups, payroll credit); nothing here is persisted. Pay states are produced only when the
 * caller passes `pay`, which only Admin and Teacher views do — a Supervisor view never carries them.
 */
export type LifecycleStateKey =
  | "SCHEDULED"
  | "CANCELLED"
  | "COMPLETED"
  | "STUDENT_ABSENT"
  | "TEACHER_ABSENT"
  | "BOTH_ABSENT"
  | "MISSED"
  | "MAKEUP_REQUIRED"
  | "MAKEUP_SCHEDULED"
  | "MAKEUP_EXPIRED"
  | "AWAITING_REPORT"
  | "REPORT_EXPIRED"
  | "REOPEN_REQUESTED"
  | "REPORT_REOPENED"
  | "PENDING_APPROVAL"
  | "REPORT_REJECTED"
  | "PENDING_SETTLEMENT"
  | "CREDITED";

export type LifecycleTone = "success" | "pending" | "danger" | "info" | "neutral";

export const LIFECYCLE_TONE: Record<LifecycleStateKey, LifecycleTone> = {
  SCHEDULED: "info",
  CANCELLED: "neutral",
  COMPLETED: "success",
  STUDENT_ABSENT: "danger",
  TEACHER_ABSENT: "danger",
  BOTH_ABSENT: "danger",
  MISSED: "danger",
  MAKEUP_REQUIRED: "pending",
  MAKEUP_SCHEDULED: "info",
  MAKEUP_EXPIRED: "danger",
  AWAITING_REPORT: "pending",
  REPORT_EXPIRED: "danger",
  REOPEN_REQUESTED: "pending",
  REPORT_REOPENED: "info",
  PENDING_APPROVAL: "pending",
  REPORT_REJECTED: "danger",
  PENDING_SETTLEMENT: "pending",
  CREDITED: "success",
};

export type StudentLifecycleInput = {
  session: {
    status: "SCHEDULED" | "COMPLETED" | "MISSED" | "CANCELLED";
    missedSource: "REQUEST" | "TEACHER_ABSENT" | "AUTO" | null;
    scheduledEnd: Date;
  };
  attendance: "PENDING" | "ATTENDED" | "STUDENT_ABSENT";
  reportStatus: string | null;
  reopening: "PENDING" | "APPROVED_OPEN" | null;
  makeup: "SCHEDULED" | "HELD" | null;
  makeupWindowExpired: boolean;
  isTrial: boolean;
  /** Admin/Teacher views only: whether the session's teacher credit exists. */
  pay?: { credited: boolean };
  now: Date;
};

/** The states one roster student's row shows, most important first. */
export function studentLifecycleStates(input: StudentLifecycleInput): LifecycleStateKey[] {
  const { session, now } = input;
  const states: LifecycleStateKey[] = [];
  const needsMakeup = (): LifecycleStateKey[] =>
    input.isTrial
      ? []
      : input.makeup === "SCHEDULED"
        ? ["MAKEUP_SCHEDULED"]
        : input.makeup === "HELD"
          ? []
          : [input.makeupWindowExpired ? "MAKEUP_EXPIRED" : "MAKEUP_REQUIRED"];

  if (session.status === "CANCELLED") return ["CANCELLED", ...needsMakeup()];
  if (session.status === "MISSED") {
    states.push(session.missedSource === "TEACHER_ABSENT" ? "TEACHER_ABSENT" : session.missedSource === "AUTO" ? "BOTH_ABSENT" : "MISSED");
    return [...states, ...needsMakeup()];
  }
  if (session.scheduledEnd.getTime() > now.getTime()) return ["SCHEDULED"];

  if (input.attendance === "STUDENT_ABSENT") states.push("STUDENT_ABSENT", ...needsMakeup());
  const settledReport = input.reportStatus === "APPROVED" || input.reportStatus === "ARCHIVED" || input.reportStatus === "REOPENED";
  if (input.attendance === "ATTENDED" && settledReport) states.push("COMPLETED");

  if (input.reportStatus === "SUBMITTED") states.push("PENDING_APPROVAL");
  else if (input.reportStatus === "REOPENED") states.push("REPORT_REOPENED");
  else if (input.reportStatus === "REJECTED") states.push("REPORT_REJECTED");
  else if (!input.reportStatus) {
    if (input.reopening === "PENDING") states.push("REOPEN_REQUESTED");
    else if (input.reopening === "APPROVED_OPEN") states.push("REPORT_REOPENED");
    else if (now.getTime() <= session.scheduledEnd.getTime() + SESSION_REPORT_WINDOW_MS) states.push("AWAITING_REPORT");
    else states.push("REPORT_EXPIRED");
  }

  // Pay: only when the student attended (A1: an absence never pays the original session).
  if (input.pay && input.attendance === "ATTENDED") states.push(input.pay.credited ? "CREDITED" : "PENDING_SETTLEMENT");
  return states;
}
