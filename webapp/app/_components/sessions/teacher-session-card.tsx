import { Link } from "../../../i18n/navigation";
import { joinWindowState } from "../../../lib/config/session-join";
import { rosterKey } from "../../../lib/reports/roster-status";
import { formatSessionDateTime } from "../../../lib/schedules/display";
import { sessionKind, type ScheduleSession } from "../../../lib/sessions/teacher-schedule";
import RosterReportAction from "../reports/roster-report-action";
import SessionJoinLink from "../session-join-link";
import SessionRequestForm from "../session-request-form";
import Icon from "../ui/icon";
import StatusBadge, { type BadgeTone } from "../ui/status-badge";
import ChangeRequestForm from "./change-request-form";

type ReportStatus = Parameters<typeof RosterReportAction>[0]["report"];
type Translate = (key: string, values?: Record<string, string | number>) => string;
/** Translators from the page: `sessions`, `trial`, `sessionLifecycle`. */
export type SessionCardCopy = { t: Translate; tTrial: Translate; tLifecycle: Translate };

const STATUS_TONE: Record<string, BadgeTone> = { SCHEDULED: "info", COMPLETED: "success", MISSED: "danger", CANCELLED: "neutral" };
const KIND_TONE = { TRIAL: "honor", MAKEUP: "pending" } as const;

/**
 * One compact session card for the teacher (My Schedule and a student's history, owner 2026-12-09). Each
 * roster row carries the student's name, the View button to that student's session history, and the
 * existing report action; the existing join link and request forms are reused unchanged. Display only.
 */
export default function TeacherSessionCard({
  session,
  now,
  timeZone,
  locale,
  joinWindowMinutes,
  reportStatuses,
  showStudentLinks = true,
  copy,
}: {
  session: ScheduleSession;
  now: Date;
  timeZone: string;
  locale: string;
  joinWindowMinutes: number;
  reportStatuses: Map<string, NonNullable<ReportStatus>>;
  showStudentLinks?: boolean;
  copy: SessionCardCopy;
}) {
  const { t, tTrial, tLifecycle } = copy;
  const subject = locale === "ar" ? session.subject.nameAr : session.subject.nameEn;
  // An ended session still SCHEDULED reads "ended · awaiting reports (X of Y)" (owner, 2026-10-25).
  const ended = session.status === "SCHEDULED" && now >= session.scheduledEnd;
  const done = session.students.filter(({ student }) => reportStatuses.has(rosterKey(session.id, student.id))).length;
  const statusLabel = ended
    ? `${t("teacher.ended")} · ${t("awaitingReports", { done, total: session.students.length })}`
    : t(`statuses.${session.status}`);
  const statusTone: BadgeTone = ended ? "pending" : STATUS_TONE[session.status] ?? "neutral";
  // Batch 5 (§8): why a missed session was missed, from stored states.
  const missed = session.status !== "MISSED" ? null
    : session.missedSource === "TEACHER_ABSENT" ? "TEACHER_ABSENT"
      : session.missedSource === "AUTO" ? "BOTH_ABSENT" : "MISSED";
  const join = session.status === "SCHEDULED" ? joinWindowState(session.scheduledStart, session.scheduledEnd, now, joinWindowMinutes) : null;
  const canChange = session.status === "SCHEDULED" && session.scheduledStart.getTime() > now.getTime();
  const canRequest = session.status === "SCHEDULED" || session.status === "COMPLETED";

  return (
    <article className="z-card rounded-xl p-4">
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
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {showStudentLinks ? (
                  <Link
                    href={`/teacher/students/${student.id}/sessions`}
                    className="btn btn-soft min-h-9 px-3 py-1 text-label-md"
                    aria-label={t("teacher.viewLabel", { name: student.user.displayName })}
                  >
                    <Icon name="visibility" size={16} />
                    <span>{t("teacher.view")}</span>
                  </Link>
                ) : null}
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
              </span>
            </li>
          );
        })}
      </ul>

      <ul className="mt-3 flex flex-col gap-1.5 text-body-sm text-on-surface-variant">
        <li className="flex items-center gap-2">
          <Icon name="schedule" size={16} className="shrink-0 text-secondary" />
          <span className="font-semibold text-primary tabular-nums">{formatSessionDateTime(session.scheduledStart, timeZone, locale)}</span>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <Icon name="school" size={16} className="shrink-0 text-secondary" />
          <span>{subject}</span>
          <StatusBadge tone="role">{t("teacher.minutes", { count: session.durationMinutes })}</StatusBadge>
        </li>
        <li className="flex flex-wrap items-center gap-2">
          <Icon name="event" size={16} className="shrink-0 text-secondary" />
          <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>
          {missed ? <StatusBadge tone="danger">{tLifecycle(`state.${missed}`)}</StatusBadge> : null}
          {session.sessionType === "GROUP" ? <StatusBadge tone="neutral">{t("types.GROUP")}</StatusBadge> : null}
        </li>
      </ul>

      {join ? (
        <div className="mt-3">
          <SessionJoinLink windowMinutes={joinWindowMinutes} sessionId={session.id} state={join} label={t("teacher.zoom")} compact />
        </div>
      ) : null}

      {canRequest ? (
        <details className="group mt-3 rounded-lg border border-outline-variant">
          <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 px-3 text-label-md font-semibold text-on-surface">
            <span className="flex items-center gap-2"><Icon name="tune" size={16} />{t("teacher.moreActions")}</span>
            <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-outline-variant px-3 pb-3">
            <SessionRequestForm sessionId={session.id} />
            {/* Batch 5 B5-22: ask staff to change a future scheduled session. */}
            {canChange ? <ChangeRequestForm sessionId={session.id} /> : null}
          </div>
        </details>
      ) : null}
    </article>
  );
}
