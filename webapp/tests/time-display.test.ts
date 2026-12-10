/**
 * Global 12-hour time display (owner directive 2026-12-06 §3): EN "10:30 AM" / "03:30 PM",
 * AR "10:30 ص" / "03:30 م". Storage and calculations stay UTC; only display changes.
 */
import { dateTimeFormatter, formatDateTime, formatTime } from "../lib/schedules/display";

const afternoon = new Date("2026-12-06T13:30:00Z"); // 15:30 in Cairo (UTC+2)
const morning = new Date("2026-12-06T08:30:00Z"); // 10:30 in Cairo

describe("formatTime", () => {
  test("English uses a two-digit 12-hour clock with an upper-case period", () => {
    expect(formatTime(afternoon, "Africa/Cairo", "en")).toBe("03:30 PM");
    expect(formatTime(morning, "Africa/Cairo", "en")).toBe("10:30 AM");
  });

  test("Arabic uses ص / م with Latin digits", () => {
    expect(formatTime(afternoon, "Africa/Cairo", "ar")).toBe("03:30 م");
    expect(formatTime(morning, "Africa/Cairo", "ar")).toBe("10:30 ص");
  });

  test("the recipient's zone decides the wall-clock time", () => {
    expect(formatTime(afternoon, "America/New_York", "en")).toBe("08:30 AM");
  });
});

describe("formatDateTime", () => {
  test("the default date-and-time style is 12-hour", () => {
    expect(formatDateTime(afternoon, "Africa/Cairo", "en")).toBe("6 Dec 2026, 03:30 PM");
    expect(formatDateTime(afternoon, "Africa/Cairo", "ar")).toBe("6 ديسمبر 2026، 03:30 م");
  });

  test("explicit hour options are forced to the 12-hour clock", () => {
    expect(formatDateTime(afternoon, "Africa/Cairo", "en", { weekday: "short", hour: "numeric", minute: "2-digit" })).toBe("Sun 03:30 PM");
    expect(formatDateTime(afternoon, "Africa/Cairo", "en", { hour: "2-digit", minute: "2-digit", hour12: false })).toBe("03:30 PM");
  });

  test("date-only formats keep their style; Arabic uses Latin digits too (owner, 2026-12-10)", () => {
    expect(formatDateTime(afternoon, "Africa/Cairo", "en", { day: "numeric", month: "long" })).toBe("6 December");
    expect(formatDateTime(afternoon, "Africa/Cairo", "ar", { day: "numeric", month: "long" })).toBe("6 ديسمبر");
    expect(formatDateTime(afternoon, "Africa/Cairo", "ar", { year: "numeric", month: "long" })).toBe("ديسمبر 2026");
  });
});

describe("dateTimeFormatter", () => {
  test("a reusable formatter gives the same output", () => {
    const format = dateTimeFormatter("en", "Africa/Cairo", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    expect(format.format(afternoon)).toBe("Sun 6 Dec, 03:30 PM");
  });
});
