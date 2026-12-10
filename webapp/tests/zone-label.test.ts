/**
 * Time-zone names for people (teacher audit T-018/T-073, 2026-12-10): the city in the reader's
 * language with the GMT offset — never a raw IANA id like "Africa/Cairo".
 */
import { zoneLabel } from "../lib/schedules/zone-label";

const winter = new Date("2026-12-10T10:00:00Z");

describe("zoneLabel", () => {
  test("known cities are named in Arabic and English with the offset", () => {
    expect(zoneLabel("Africa/Cairo", "ar", winter)).toBe("القاهرة (GMT+2)");
    expect(zoneLabel("Africa/Cairo", "en", winter)).toBe("Cairo (GMT+2)");
    expect(zoneLabel("America/New_York", "en", winter)).toBe("New York (GMT-5)");
  });

  test("an unknown zone falls back to its city part, still with the offset", () => {
    expect(zoneLabel("Asia/Kathmandu", "en", winter)).toBe("Kathmandu (GMT+5:45)");
  });
});
