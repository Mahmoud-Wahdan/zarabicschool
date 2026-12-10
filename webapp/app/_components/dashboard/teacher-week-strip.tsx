import { Link } from "../../../i18n/navigation";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
import { localDayRange, nextYmd } from "../../../lib/sessions/teacher-schedule";
import Icon from "../ui/icon";

/**
 * "This week" on the teacher's home (teacher audit T-010, 2026-12-10): today and the next six
 * days as one row of day buttons with a class count, each opening that day on My Schedule.
 * Replaces the full calendar that used to repeat the Week view here.
 * `t` is the page's `dashboard` translator.
 */
export default function TeacherWeekStrip({
  starts,
  today,
  timeZone,
  locale,
  t,
}: {
  starts: Date[];
  today: string;
  timeZone: string;
  locale: string;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  // Arabic "short" weekdays are the full names; seven columns on a phone need the narrow form.
  const weekday = localeDateTimeFormat(locale, { timeZone: "UTC", weekday: locale === "ar" ? "narrow" : "short" });
  const dayNumber = localeDateTimeFormat(locale, { timeZone: "UTC", day: "numeric" });
  const longDay = localeDateTimeFormat(locale, { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  const days: string[] = [today];
  while (days.length < 7) days.push(nextYmd(days[days.length - 1]));

  return (
    <section className="z-card rounded-xl p-4 sm:p-6" aria-labelledby="teacher-week">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="teacher-week" className="text-title-md font-semibold text-primary">{t("teacher.home.weekTitle")}</h2>
        <Link href="/teacher/sessions?tab=week" className="inline-flex min-h-11 items-center gap-1 text-label-md font-semibold text-secondary underline-offset-2 hover:underline">
          {t("teacher.home.weekAll")}
          <Icon name={locale === "ar" ? "chevron_left" : "chevron_right"} size={18} />
        </Link>
      </div>
      <ol className="mt-3 grid grid-cols-7 gap-1.5">
        {days.map((ymd) => {
          const range = localDayRange(ymd, timeZone);
          const count = starts.filter((start) => start >= range.start && start < range.end).length;
          const noon = new Date(`${ymd}T12:00:00Z`);
          const isToday = ymd === today;
          return (
            <li key={ymd}>
              <Link
                href={`/teacher/sessions?date=${ymd}`}
                aria-label={t("teacher.home.weekDayLabel", { day: longDay.format(noon), count })}
                aria-current={isToday ? "date" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-2 text-center transition-colors ${
                  isToday ? "border-secondary bg-secondary/10" : "border-outline-variant hover:bg-surface-container-low"
                }`}
              >
                <span className="text-label-sm text-on-surface-variant">{weekday.format(noon)}</span>
                <span className={`text-title-md font-bold tabular-nums ${isToday ? "text-secondary" : "text-primary"}`}>{dayNumber.format(noon)}</span>
                <span className={`text-label-sm tabular-nums ${count ? "font-semibold text-on-surface" : "text-on-surface-variant"}`} aria-hidden="true">
                  {count ? count : "·"}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
