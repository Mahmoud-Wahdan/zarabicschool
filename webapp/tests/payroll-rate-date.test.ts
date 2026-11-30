import { dateInputToUtcStart, todayDateInput } from "../lib/schedules/form-times";

test("interprets an Admin-selected rate date as midnight in the Admin timezone", () => {
  expect(dateInputToUtcStart("2026-11-30", "Africa/Cairo").toISOString()).toBe("2026-11-29T22:00:00.000Z");
});

test("pending-teacher approval uses the current date in the Admin timezone near midnight", () => {
  const now = new Date("2026-11-29T22:30:00.000Z");
  const effectiveDate = todayDateInput(now, "Africa/Cairo");

  expect(effectiveDate).toBe("2026-11-30");
  expect(dateInputToUtcStart(effectiveDate, "Africa/Cairo").toISOString()).toBe("2026-11-29T22:00:00.000Z");
});
