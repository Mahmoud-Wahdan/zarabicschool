/**
 * Session report submission window (owner directive 2026-12-06 §4): a teacher may submit
 * a session's first report for 7 days after its scheduled end. Resubmitting a report
 * that staff sent back is not limited by this window. Expired sessions stay in history.
 */
export const SESSION_REPORT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function sessionReportWindowOpen(scheduledEnd: Date, now: Date): boolean {
  return now.getTime() <= scheduledEnd.getTime() + SESSION_REPORT_WINDOW_MS;
}
