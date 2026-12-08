/**
 * Every date/time shown in the app goes through here with an EXPLICIT zone — the
 * viewer's stored zone (or the recipient's for messages). A bare Intl call would use
 * the host's or the browser's zone (time-zone audit, 2026-10-27; test ZF-03).
 *
 * Times are always shown on a 12-hour clock with a two-digit hour (owner directive
 * 2026-12-06 §3): English "03:30 PM", Arabic "03:30 م" with Latin digits, as in the
 * owner's example. Date-only formats keep their existing locale output. Only display
 * changes; storage, ISO values and zone conversion stay as they are.
 */
const DATE_STYLE_FIELDS: Record<NonNullable<Intl.DateTimeFormatOptions["dateStyle"]>, Intl.DateTimeFormatOptions> = {
  full: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  long: { day: "numeric", month: "long", year: "numeric" },
  medium: { day: "numeric", month: "short", year: "numeric" },
  short: { day: "2-digit", month: "2-digit", year: "numeric" },
};

function showsTime(options: Intl.DateTimeFormatOptions): boolean {
  return options.timeStyle !== undefined || options.hour !== undefined;
}

/** Intl options with any time part forced to "hh:mm" on the 12-hour clock. */
export function twelveHourOptions(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions {
  if (!showsTime(options)) return options;
  // `timeStyle`/`dateStyle` cannot be mixed with explicit fields and ignore the hour width.
  const { dateStyle, timeStyle, hour12, hourCycle, ...rest } = options;
  void timeStyle;
  void hour12;
  void hourCycle;
  return {
    ...(dateStyle ? DATE_STYLE_FIELDS[dateStyle] : {}),
    ...rest,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h12",
  };
}

/**
 * Accepts the app locale ("ar"/"en") or the Intl tag callers already derive from it.
 * Other report languages (fr/de/tr) keep their own locale with the 12-hour clock.
 */
function intlLocale(locale: string, withTime: boolean): string {
  if (locale.startsWith("ar")) return withTime ? "ar-EG-u-nu-latn" : "ar-EG";
  if (locale.startsWith("en")) return "en-GB";
  return locale;
}

/** A reusable zone-explicit formatter (for lists); same output as `formatDateTime`. */
export function dateTimeFormatter(locale: string, timeZone: string | undefined, options: Intl.DateTimeFormatOptions) {
  const withTime = showsTime(options);
  const intl = new Intl.DateTimeFormat(intlLocale(locale, withTime), { ...twelveHourOptions(options), timeZone });
  return {
    format(instant: Date | string | number): string {
      const date = new Date(instant);
      if (!withTime) return intl.format(date);
      // en-GB writes "pm"; the owner's format is "PM".
      return intl
        .formatToParts(date)
        .map((part) => (part.type === "dayPeriod" ? part.value.toUpperCase() : part.value))
        .join("");
    },
  };
}

/** Drop-in for `new Intl.DateTimeFormat(locale, { timeZone, ... })` with the 12-hour rule applied. */
export function localeDateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions) {
  const { timeZone, ...rest } = options;
  return dateTimeFormatter(locale, timeZone, rest);
}

export function formatDateTime(
  instant: Date | string,
  timeZone: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium", timeStyle: "short" },
): string {
  return dateTimeFormatter(locale, timeZone, options).format(instant);
}

/** "03:30 PM" / "03:30 م" in the given zone. */
export function formatTime(instant: Date | string, timeZone: string, locale: string): string {
  return formatDateTime(instant, timeZone, locale, { hour: "2-digit", minute: "2-digit" });
}

export function formatSessionDateTime(instant: Date | string, timeZone: string, locale: string): string {
  return formatDateTime(instant, timeZone, locale);
}
