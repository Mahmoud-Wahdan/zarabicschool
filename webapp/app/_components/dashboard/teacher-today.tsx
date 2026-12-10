import { Link } from "../../../i18n/navigation";
import { rosterKey } from "../../../lib/reports/roster-status";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
import { teacherSessionState } from "../../../lib/sessions/session-state";
import type { ScheduleSession } from "../../../lib/sessions/teacher-schedule";
import SessionStateBadge from "../sessions/session-state-badge";
import Icon from "../ui/icon";

/**
 * Today on the teacher's home (teacher audit T-005/T-007, 2026-12-10): one row per class with
 * the time range first, then the one state and the one action that state allows (join, write
 * the report) — the same derived state as the schedule card. Display only.
 * `t` is the page's `dashboard` translator.
 */
export default function TeacherToday({
  sessions,
  reportStatuses,
  now,
  timeZone,
  locale,
  joinWindowMinutes,
  t,
}: {
  sessions: ScheduleSession[];
  reportStatuses: Map<string, unknown>;
  now: Date;
  timeZone: string;
  locale: string;
  joinWindowMinutes: number;
  t: (key: string, values?: Record<string, string | number>) => string;
}) {
  const time = localeDateTimeFormat(locale, { timeZone, hour: "numeric", minute: "2-digit" });
  const subject = (session: ScheduleSession) => (locale === "ar" ? session.subject.nameAr : session.subject.nameEn);
  const separator = locale === "ar" ? "، " : ", ";

  return (
    <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby="teacher-today">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="teacher-today" className="text-title-md font-semibold text-primary">{t("teacher.todayTitle")}</h2>
        <span className="text-label-md text-on-surface-variant tabular-nums">{t("teacher.home.todayCount", { count: sessions.length })}</span>
      </div>
      {sessions.length ? (
        <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
          {sessions.map((session) => {
            const owed = session.students.filter(({ student }) => !reportStatuses.has(rosterKey(session.id, student.id)));
            const state = teacherSessionState(session, now, joinWindowMinutes, { done: session.students.length - owed.length, total: session.students.length });
            return (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3">
                <div className="min-w-0">
                  <p className={`text-body-md font-semibold tabular-nums ${state === "cancelled" ? "text-on-surface-variant line-through" : "text-primary"}`}>
                    {time.format(session.scheduledStart)} – {time.format(session.scheduledEnd)}
                  </p>
                  <p className="truncate text-body-sm text-on-surface-variant">
                    {subject(session)} · {session.students.map(({ student }) => student.user.displayName).join(separator) || "—"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <SessionStateBadge state={state} label={t(`teacher.home.state.${state}`)} />
                  {state === "joinable" || state === "live" ? (
                    <a href={`/api/sessions/${session.id}/join`} target="_blank" rel="noreferrer" className="btn btn-primary min-h-11 px-4">
                      <Icon name="videocam" size={18} />
                      <span>{t("teacher.home.join")}</span>
                    </a>
                  ) : null}
                  {state === "needsReport" && owed[0] ? (
                    <Link href={`/teacher/sessions/${session.id}/report?studentId=${owed[0].student.id}`} className="btn btn-outline min-h-11 px-4">
                      <Icon name="edit_note" size={18} />
                      <span>{t("teacher.home.writeReport")}</span>
                    </Link>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-body-sm text-on-surface-variant">{t("teacher.todayEmpty")}</p>
      )}
    </section>
  );
}
