import { joinWindowState } from "../config/session-join";

export type TeacherSessionState = "upcoming" | "joinable" | "live" | "needsReport" | "submitted" | "done" | "missed" | "cancelled";

/**
 * The one state a teacher sees for a session (teacher audit T-005/T-031, 2026-12-10), shared by
 * the dashboard's Today list and the schedule card so both say the same thing. Derived for
 * display only from the stored status, the clock, the join window and the teacher's reports.
 */
export function teacherSessionState(
  session: { scheduledStart: Date; scheduledEnd: Date; status: string },
  now: Date,
  joinWindowMinutes: number,
  reports: { done: number; total: number },
): TeacherSessionState {
  if (session.status === "CANCELLED") return "cancelled";
  if (session.status === "MISSED") return "missed";
  const reportsOwed = reports.done < reports.total;
  if (session.status === "COMPLETED") return reportsOwed ? "needsReport" : "done";
  if (now >= session.scheduledEnd) return reportsOwed ? "needsReport" : "submitted";
  if (now >= session.scheduledStart) return "live";
  return joinWindowState(session.scheduledStart, session.scheduledEnd, now, joinWindowMinutes) === "open" ? "joinable" : "upcoming";
}
