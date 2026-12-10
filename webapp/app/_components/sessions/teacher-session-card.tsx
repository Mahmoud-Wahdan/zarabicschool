import { Link } from "../../../i18n/navigation";
import { rosterKey } from "../../../lib/reports/roster-status";
import { formatDateTime, localeDateTimeFormat } from "../../../lib/schedules/display";
import { teacherSessionState } from "../../../lib/sessions/session-state";
import { sessionKind, type ScheduleSession } from "../../../lib/sessions/teacher-schedule";
import RosterReportAction from "../reports/roster-report-action";
import SessionRequestForm from "../session-request-form";
import Icon from "../ui/icon";
import StatusBadge from "../ui/status-badge";
import ChangeRequestForm from "./change-request-form";
import SessionStateBadge from "./session-state-badge";

type ReportStatus = Parameters<typeof RosterReportAction>[0]["report"];
type Translate = (key: string, values?: Record<string, string | number>) => string;
/** Translators from the page: `sessions`, `trial`, `sessionLifecycle`, `dashboard`. */
export type SessionCardCopy = { t: Translate; tTrial: Translate; tLifecycle: Translate; tDashboard: Translate };

const KIND_TONE = { TRIAL: "honor", MAKEUP: "pending" } as const;

/**
 * One session card for the teacher (My Schedule and a student's history; owner 2026-12-09,
 * redesigned after the teacher audit 2026-12-10). Time range and one state first, then the one
 * action that state allows: join while the window is open, the report once the class has ended,
 * otherwise when joining opens. The student-history link and requests stay secondary. Display only.
 */
export default function TeacherSessionCard({
  session,
  now,
  timeZone,
  locale,
  joinWindowMinutes,
  reportStatuses,
  showStudentLinks = true,
  showDate = false,
  copy,
}: {
  session: ScheduleSession;
  now: Date;
  timeZone: string;
  locale: string;
  joinWindowMinutes: number;
  reportStatuses: Map<string, NonNullable<ReportStatus>>;
  showStudentLinks?: boolean;
  /** Inside a day section the date is the heading; history cards need it on the card. */
  showDate?: boolean;
  copy: SessionCardCopy;
}) {
  const { t, tTrial, tLifecycle, tDashboard } = copy;
  const subject = locale === "ar" ? session.subject.nameAr : session.subject.nameEn;
  const done = session.students.filter(({ student }) => reportStatuses.has(rosterKey(session.id, student.id))).length;
  const state = teacherSessionState(session, now, joinWindowMinutes, { done, total: session.students.length });
  const time = localeDateTimeFormat(locale, { timeZone, hour: "numeric", minute: "2-digit" });
  // Batch 5 (§8): why a missed session was missed, from stored states.
  const missed = session.status !== "MISSED" ? null
    : session.missedSource === "TEACHER_ABSENT" ? "TEACHER_ABSENT"
      : session.missedSource === "AUTO" ? "BOTH_ABSENT" : "MISSED";
  const ended = state === "needsReport" || state === "submitted" || state === "done";
  const canChange = session.status === "SCHEDULED" && session.scheduledStart.getTime() > now.getTime();
  const canRequest = session.status === "SCHEDULED" || session.status === "COMPLETED";
  const opensAt = new Date(session.scheduledStart.getTime() - joinWindowMinutes * 60_000);

  return (
    <article className="z-card flex flex-col gap-3 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={`text-title-md font-bold tabular-nums ${state === "cancelled" ? "text-on-surface-variant line-through" : "text-primary"}`}>
            {time.format(session.scheduledStart)} – {time.format(session.scheduledEnd)}
          </p>
          {showDate ? (
            <p className="text-body-sm text-on-surface-variant tabular-nums">{formatDateTime(session.scheduledStart, timeZone, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          ) : null}
        </div>
        <span className="flex flex-wrap items-center gap-1.5">
          <SessionStateBadge state={state} label={tDashboard(`teacher.home.state.${state}`)} />
          {missed ? <StatusBadge tone="danger">{tLifecycle(`state.${missed}`)}</StatusBadge> : null}
        </span>
      </div>

      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm text-on-surface-variant">
        <Icon name="school" size={16} className="shrink-0 text-secondary" />
        <span>{subject}</span>
        <span aria-hidden="true">·</span>
        <span className="tabular-nums">{t("teacher.minutes", { count: session.durationMinutes })}</span>
      </p>

      <ul className="flex flex-col gap-2">
        {session.students.map(({ student, trialSession }) => {
          const kind = sessionKind(session, student.id);
          return (
            <li key={student.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="font-semibold text-on-surface">{student.user.displayName}</span>
                {kind !== "REGULAR" ? (
                  <StatusBadge tone={KIND_TONE[kind]}>{kind === "TRIAL" && trialSession ? tTrial("teacherSession") : t(`teacher.kinds.${kind}`)}</StatusBadge>
                ) : null}
                {showStudentLinks ? (
                  <Link
                    href={`/teacher/students/${student.id}/sessions`}
                    className="inline-flex min-h-11 items-center gap-1 text-label-md font-semibold text-secondary underline-offset-2 hover:underline"
                    aria-label={t("teacher.viewLabel", { name: student.user.displayName })}
                  >
                    <Icon name="history" size={16} />
                    <span>{t("teacher.studentHistory")}</span>
                  </Link>
                ) : null}
              </span>
              {ended ? (
                <RosterReportAction
                  sessionId={session.id}
                  studentId={student.id}
                  sessionStatus={session.status}
                  scheduledEnd={session.scheduledEnd}
                  now={now}
                  timezone={timeZone}
                  locale={locale}
                  report={reportStatuses.get(rosterKey(session.id, student.id)) ?? null}
                />
              ) : null}
            </li>
          );
        })}
      </ul>

      {state === "joinable" || state === "live" ? (
        <a href={`/api/sessions/${session.id}/join`} target="_blank" rel="noreferrer" className="btn btn-primary min-h-12 w-full text-body-md">
          <Icon name="videocam" size={20} />
          <span>{t("teacher.join")}</span>
        </a>
      ) : state === "upcoming" ? (
        <p className="flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-surface-container-low px-3 text-body-sm text-on-surface-variant tabular-nums">
          <Icon name="schedule" size={16} />
          {t("teacher.opensAt", { time: time.format(opensAt) })}
        </p>
      ) : null}

      {canRequest ? (
        <details className="group">
          <summary className="ms-auto flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-lg px-3 text-label-md font-semibold text-on-surface-variant hover:bg-surface-container-low">
            <Icon name="tune" size={16} />
            {t("teacher.more")}
            <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-2 border-t border-outline-variant pt-1">
            <SessionRequestForm sessionId={session.id} />
            {/* Batch 5 B5-22: ask staff to change a future scheduled session. */}
            {canChange ? <ChangeRequestForm sessionId={session.id} /> : null}
          </div>
        </details>
      ) : null}
    </article>
  );
}
