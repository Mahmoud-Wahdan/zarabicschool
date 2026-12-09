import { wallClockInputToUtc, zonedYmd } from "../schedules/recurrence";

/**
 * Reschedule window (Batch 5 B5-02, owner Q5, R07): a session may be moved to any start up to the end of
 * the same day-of-month one calendar month after its ORIGINAL scheduled date, both read in the academy
 * time zone. A missing day clamps to the month's last day (Jan 31 → Feb 28/29). The window is counted in
 * calendar days, so a DST change cannot shift it. Repeated reschedules keep the original as the anchor.
 */
export function rescheduleWindowLastDay(originalStart: Date, timeZone: string): string {
  const [year, month, day] = zonedYmd(originalStart, timeZone).split("-").map(Number);
  const targetYear = month === 12 ? year + 1 : year;
  const targetMonth = month === 12 ? 1 : month + 1;
  const daysInTarget = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  const targetDay = Math.min(day, daysInTarget);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

/** The first instant past the window: academy-local midnight after the last allowed day (exclusive). */
export function rescheduleWindowEnd(originalStart: Date, timeZone: string): Date {
  const lastDay = rescheduleWindowLastDay(originalStart, timeZone);
  const nextDay = new Date(new Date(`${lastDay}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return wallClockInputToUtc(`${nextDay}T00:00`, timeZone);
}

export type RescheduleWindowDecision =
  | { ok: true; deadline: Date; overridden: boolean }
  | { ok: false; code: "RESCHEDULE_WINDOW_EXCEEDED" | "RESCHEDULE_OVERRIDE_REASON_REQUIRED"; deadline: Date };

/** Only an Admin may go past the window, and only with a reason (Q5); a Supervisor never may. */
export function evaluateRescheduleWindow(input: {
  originalStart: Date;
  newStart: Date;
  timeZone: string;
  role: string;
  overrideReason?: string | null;
}): RescheduleWindowDecision {
  const deadline = rescheduleWindowEnd(input.originalStart, input.timeZone);
  if (input.newStart.getTime() < deadline.getTime()) return { ok: true, deadline, overridden: false };
  if (input.role !== "ADMIN") return { ok: false, code: "RESCHEDULE_WINDOW_EXCEEDED", deadline };
  if (!input.overrideReason?.trim()) return { ok: false, code: "RESCHEDULE_OVERRIDE_REASON_REQUIRED", deadline };
  return { ok: true, deadline, overridden: true };
}
