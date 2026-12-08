/**
 * Time left before a session, rounded up to the minute so "0 minutes" never shows while
 * it has not started. More than a day ahead is "later" (the date is shown instead).
 */
export function countdownParts(start: Date, now: Date): { state: "started" | "soon" | "later"; hours: number; minutes: number } {
  const totalMinutes = Math.ceil((start.getTime() - now.getTime()) / 60_000);
  if (totalMinutes <= 0) return { state: "started", hours: 0, minutes: 0 };
  return {
    state: totalMinutes > 24 * 60 ? "later" : "soon",
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
  };
}
