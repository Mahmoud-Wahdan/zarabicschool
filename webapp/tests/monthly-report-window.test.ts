/**
 * Monthly report submission window (owner directive 2026-12-06 §4): a month's report is
 * submitted during the first 7 days of the FOLLOWING month, in the teacher's local
 * calendar. Edits keep the existing 7-day edit window after submission.
 */
import { monthlySubmissionOpen } from "../lib/reports/month-key";

const CAIRO = "Africa/Cairo"; // UTC+2 in winter

describe("monthlySubmissionOpen", () => {
  test("open for the previous month from the 1st through the 7th local day", () => {
    expect(monthlySubmissionOpen("2026-11", CAIRO, new Date("2026-11-30T22:30:00Z"))).toBe(true); // 1 Dec 00:30 Cairo
    expect(monthlySubmissionOpen("2026-11", CAIRO, new Date("2026-12-07T21:59:00Z"))).toBe(true); // 7 Dec 23:59
  });

  test("closed from the 8th", () => {
    expect(monthlySubmissionOpen("2026-11", CAIRO, new Date("2026-12-07T22:00:00Z"))).toBe(false); // 8 Dec 00:00
  });

  test("the current month and older months are closed", () => {
    expect(monthlySubmissionOpen("2026-12", CAIRO, new Date("2026-12-03T10:00:00Z"))).toBe(false);
    expect(monthlySubmissionOpen("2026-10", CAIRO, new Date("2026-12-03T10:00:00Z"))).toBe(false);
  });

  test("January reports on December", () => {
    expect(monthlySubmissionOpen("2026-12", CAIRO, new Date("2027-01-05T10:00:00Z"))).toBe(true);
  });
});
