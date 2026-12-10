/** Arabic names for the zones families and teachers live in most; others fall back to the IANA city. */
const ARABIC_CITY: Record<string, string> = {
  "Africa/Cairo": "القاهرة",
  "Asia/Riyadh": "الرياض",
  "Asia/Dubai": "دبي",
  "Asia/Kuwait": "الكويت",
  "Asia/Qatar": "الدوحة",
  "Asia/Bahrain": "البحرين",
  "Asia/Muscat": "مسقط",
  "Asia/Amman": "عمّان",
  "Asia/Beirut": "بيروت",
  "Asia/Baghdad": "بغداد",
  "Africa/Casablanca": "الدار البيضاء",
  "Africa/Tunis": "تونس",
  "Africa/Algiers": "الجزائر",
  "Europe/London": "لندن",
  "Europe/Paris": "باريس",
  "Europe/Berlin": "برلين",
  "Europe/Istanbul": "إسطنبول",
  "America/New_York": "نيويورك",
  "America/Chicago": "شيكاغو",
  "America/Los_Angeles": "لوس أنجلوس",
  "America/Toronto": "تورونتو",
  "Australia/Sydney": "سيدني",
};

/**
 * A time zone as people read it (teacher audit T-018/T-073, 2026-12-10): "القاهرة (GMT+2)" /
 * "Cairo (GMT+2)", never a raw IANA id. The offset is the one in force at `at`.
 */
export function zoneLabel(timeZone: string, locale: string, at: Date = new Date()): string {
  const city = (locale === "ar" && ARABIC_CITY[timeZone]) || (timeZone.split("/").pop() ?? timeZone).replace(/_/g, " ");
  const offset = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((part) => part.type === "timeZoneName")?.value;
  return offset ? `${city} (${offset})` : city;
}
