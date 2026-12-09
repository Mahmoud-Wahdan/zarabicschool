import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import RosterReportAction from "../../../_components/reports/roster-report-action";
import SessionJoinLink from "../../../_components/session-join-link";
import StatusBadge from "../../../_components/ui/status-badge";
import SessionRequestForm from "../../../_components/session-request-form";
import ChangeRequestForm from "../../../_components/sessions/change-request-form";
import TeacherRequests from "../../../_components/sessions/teacher-requests";
import Icon from "../../../_components/ui/icon";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { joinWindowState } from "../../../../lib/config/session-join";
import { getJoinWindowMinutes } from "../../../../lib/sessions/join-window";
import { getTeacherRosterReportStatuses, rosterKey } from "../../../../lib/reports/roster-status";
import { formatSessionDateTime } from "../../../../lib/schedules/display";
import { wallClockInputToUtc } from "../../../../lib/schedules/recurrence";
import PageHeader from "../../../_components/ui/page-header";

export default async function TeacherSessionsPage() {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tTrial] = await Promise.all([getTranslations("sessions"), getTranslations("trial")]);
  const now = new Date();
  const joinWindowMinutes = await getJoinWindowMinutes(user.academyId);
  // C6 (plan approved 2026-10-25): a bounded window (7 days back … 30 days ahead)
  // instead of "the oldest 100", which hid today's sessions from a teacher with a
  // long history. The cap stays as a safety net.
  const DAY_MS = 24 * 60 * 60 * 1000;
  const sessions = await prisma.session.findMany({
    where: {
      academyId: user.academyId,
      teacher: { userId: user.id },
      scheduledStart: { gte: new Date(now.getTime() - 7 * DAY_MS), lt: new Date(now.getTime() + 30 * DAY_MS) },
    },
    orderBy: { scheduledStart: "asc" },
    take: 200,
    include: {
      subject: { select: { nameEn: true, nameAr: true } },
      students: { select: { student: { select: { id: true, user: { select: { displayName: true } } } }, trialSession: { select: { id: true } } } },
    },
  });
  const teacherProfile = await prisma.teacher.findFirst({ where: { academyId: user.academyId, userId: user.id }, select: { id: true } });
  const tLifecycle = await getTranslations("sessionLifecycle");
  // Batch 5 (§8): why a missed session was missed, from stored states (no new state).
  const missedBadge = (session: { status: string; missedSource: string | null }) =>
    session.status !== "MISSED"
      ? null
      : session.missedSource === "TEACHER_ABSENT"
        ? "TEACHER_ABSENT"
        : session.missedSource === "AUTO"
          ? "BOTH_ABSENT"
          : "MISSED";
  const reportStatuses = await getTeacherRosterReportStatuses(
    user.id,
    user.academyId,
    sessions.map((session) => session.id),
  );

  // Today = the viewer's local day (DST-safe through the shared wall-clock helper).
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: user.timezone }).format(now);
  const dayStart = wallClockInputToUtc(`${ymd}T00:00`, user.timezone);
  const nextYmd = new Date(new Date(`${ymd}T00:00:00Z`).getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const dayEnd = wallClockInputToUtc(`${nextYmd}T00:00`, user.timezone);
  const todays = sessions.filter((session) => session.scheduledStart >= dayStart && session.scheduledStart < dayEnd);
  const subjectName = (subject: { nameEn: string; nameAr: string }) =>
    locale === "ar" ? subject.nameAr : subject.nameEn;
  // Display only: an ended session that is not COMPLETED yet reads "ended · awaiting
  // reports (X of Y)" — the session completes when the last roster report is submitted
  // (owner, 2026-10-25). Derived from existing data; no extra status value.
  const statusLabel = (session: (typeof sessions)[number]) => {
    if (session.status !== "SCHEDULED" || now < session.scheduledEnd) return t(`statuses.${session.status}`);
    const done = session.students.filter(({ student }) => reportStatuses.has(rosterKey(session.id, student.id))).length;
    return `${t("teacher.ended")} · ${t("awaitingReports", { done, total: session.students.length })}`;
  };

  const roster = (session: (typeof sessions)[number], withZoom: boolean) => {
    const state = withZoom && session.status === "SCHEDULED" ? joinWindowState(session.scheduledStart, session.scheduledEnd, now, joinWindowMinutes) : null;
    return (
      <ul className="mt-3 space-y-2">
        {session.students.map(({ student, trialSession }) => (
          <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-outline-variant p-3">
            <span className="text-sm">
              <Icon name="person" size={16} className="align-middle" /> {student.user.displayName}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {trialSession ? <span className="badge badge--pending">{tTrial("teacherSession")}</span> : null}
              {/* One button: the join link (D45 — the host link is for Admin/Supervisor only). */}
              {state ? (
                <SessionJoinLink windowMinutes={joinWindowMinutes} sessionId={session.id} state={state} label={t("teacher.zoom")} compact />
              ) : null}
              <RosterReportAction
                sessionId={session.id}
                studentId={student.id}
                sessionStatus={session.status}
                scheduledEnd={session.scheduledEnd}
                now={now}
                timezone={user.timezone}
                locale={locale}
                report={reportStatuses.get(rosterKey(session.id, student.id)) ?? null}
              />
            </span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("teacher.title")} subtitle={t("teacher.subtitle")} />

      <section className="mt-6 space-y-3">
        <h2 className="text-headline-sm font-bold text-primary">{t("teacher.today")}</h2>
        {todays.map((session) => (
          <article key={session.id} className="z-card lift-card rounded-xl p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <strong className="text-primary">{subjectName(session.subject)}</strong>
              <span className="text-body-sm text-on-surface-variant">
                {formatSessionDateTime(session.scheduledStart, user.timezone, locale)} · {statusLabel(session)} · {t(`types.${session.sessionType}`)}
              </span>
            </div>
            {roster(session, true)}
          </article>
        ))}
        {!todays.length ? <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{t("teacher.todayEmpty")}</p> : null}
      </section>

      <section className="mt-6 space-y-3">
        <h2 className="text-headline-sm font-bold text-primary">{t("teacher.upcoming")}</h2>
        {sessions.map((session) => (
          <article key={session.id} className="z-card lift-card rounded-xl p-5">
            <div className="flex flex-wrap justify-between gap-3">
              <strong className="text-primary">{subjectName(session.subject)}</strong>
              <span className="text-body-sm text-on-surface-variant">{formatSessionDateTime(session.scheduledStart, user.timezone, locale)}</span>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant">
              {statusLabel(session)} · {t(`types.${session.sessionType}`)}
              {missedBadge(session) ? <StatusBadge tone="danger">{tLifecycle(`state.${missedBadge(session)}`)}</StatusBadge> : null}
            </p>
            {roster(session, true)}
            {session.status === "SCHEDULED" || session.status === "COMPLETED" ? <SessionRequestForm sessionId={session.id} /> : null}
            {/* Batch 5 B5-22: ask staff to change a future scheduled session. */}
            {session.status === "SCHEDULED" && session.scheduledStart.getTime() > now.getTime() ? <ChangeRequestForm sessionId={session.id} /> : null}
          </article>
        ))}
        {!sessions.length ? <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{t("empty")}</p> : null}
      </section>

      {teacherProfile ? <TeacherRequests teacherId={teacherProfile.id} userId={user.id} academyId={user.academyId} timeZone={user.timezone} locale={locale} /> : null}
    </DashboardShell>
  );
}
