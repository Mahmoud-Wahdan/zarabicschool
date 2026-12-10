import { getTranslations } from "next-intl/server";

import { Link } from "../../../i18n/navigation";
import Icon, { type IconName } from "../ui/icon";
import { type BadgeTone } from "../ui/status-badge";
import { localeDateTimeFormat } from "../../../lib/schedules/display";

/**
 * Shared parts of the operations dashboards (Admin and Supervisor, owner 2026-10-31):
 * today's sessions and "needs you" rows. No money here.
 */

type OpsSession = { scheduledStart: Date; scheduledEnd: Date; status: string };

/** One row of "needs you": a count that links to where it is handled. */
export function ActionRow({ href, icon, label, count, tone }: { href: string; icon: IconName; label: string; count: number; tone: BadgeTone }) {
  return (
    <li>
      <Link href={href} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-container-low">
        <span className="flex items-center gap-2.5 text-body-md text-on-surface">
          <Icon name={icon} size={20} className="text-on-surface-variant" />
          {label}
        </span>
        <span className={`badge ${count > 0 ? `badge--${tone}` : "badge--neutral"} tabular-nums`}>{count}</span>
      </Link>
    </li>
  );
}

type LateSession = { id: string; scheduledStart: Date; teacherName: string; subject: { nameAr: string; nameEn: string } };

/** Running classes the teacher has not joined (same rule as the WhatsApp T+3 nudge). Hidden when empty. */
export async function LateSessionsAlert({ sessions, minutes, timeZone, locale }: { sessions: LateSession[]; minutes: number; timeZone: string; locale: string }) {
  if (!sessions.length) return null;
  const t = await getTranslations("adminDash");
  const time = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone, hour: "numeric", minute: "2-digit" });
  return (
    <section className="z-card mb-4 rounded-xl border border-error p-4 sm:p-6" aria-labelledby="dash-late" role="alert">
      <div className="flex items-center gap-2">
        <Icon name="warning" size={20} className="text-error" />
        <h2 id="dash-late" className="text-title-md font-semibold text-on-surface">{t("lateTitle")}</h2>
        <span className="badge badge--danger tabular-nums">{sessions.length}</span>
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{t("lateHint", { minutes })}</p>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-body-md text-on-surface">
              {session.teacherName} · {locale === "ar" ? session.subject.nameAr : session.subject.nameEn}
              <span className="ms-2 text-label-md text-on-surface-variant tabular-nums">{time.format(session.scheduledStart)}</span>
            </span>
            <Link className="btn btn-outline" href={`/admin/sessions?session=${session.id}#session-${session.id}`}>{t("openSession")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Ended in the last 48 hours with no platform join and no report (owner's "missed"
 * definition). A staff follow-up list only: the session status is never changed for them.
 */
export async function UnattendedSessionsCard({ sessions, timeZone, locale }: { sessions: LateSession[]; timeZone: string; locale: string }) {
  if (!sessions.length) return null;
  const t = await getTranslations("adminDash");
  const when = localeDateTimeFormat(locale, { timeZone, weekday: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section className="z-card mb-4 rounded-xl border border-outline p-4 sm:p-6" aria-labelledby="dash-unattended">
      <div className="flex items-center gap-2">
        <Icon name="event_busy" size={20} className="text-on-surface-variant" />
        <h2 id="dash-unattended" className="text-title-md font-semibold text-on-surface">{t("unattendedTitle")}</h2>
        <span className="badge badge--pending tabular-nums">{sessions.length}</span>
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{t("unattendedHint")}</p>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {sessions.map((session) => (
          <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-body-md text-on-surface">
              {session.teacherName} · {locale === "ar" ? session.subject.nameAr : session.subject.nameEn}
              <span className="ms-2 text-label-md text-on-surface-variant tabular-nums">{when.format(session.scheduledStart)}</span>
            </span>
            <Link className="btn btn-outline" href={`/admin/sessions?session=${session.id}#session-${session.id}`}>{t("openSession")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type MakeupItem = {
  sessionId: string;
  studentId: string;
  studentName: string;
  teacherName: string;
  subject: { nameAr: string; nameEn: string };
  scheduledStart: Date;
  reason: "STUDENT_ABSENT" | "TEACHER_ABSENT" | "BOTH_ABSENT" | "MISSED";
  lastDay: string;
  expired: boolean;
};

/**
 * Batch 5 (A1, A3, A10, R11): absences still waiting for a makeup. Expired windows come first and are
 * marked: nothing was deducted, cancelled or paid; staff decide on the session page. Hidden when empty.
 */
export async function MakeupFollowUpsCard({ items, timeZone, locale }: { items: MakeupItem[]; timeZone: string; locale: string }) {
  if (!items.length) return null;
  const t = await getTranslations("adminDash");
  const tLifecycle = await getTranslations("sessionLifecycle");
  const when = localeDateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const day = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" });
  const sorted = [...items].sort((a, b) => Number(b.expired) - Number(a.expired));
  const expiredCount = items.filter((item) => item.expired).length;
  return (
    <section className="z-card mb-4 rounded-xl border border-outline p-4 sm:p-6" aria-labelledby="dash-makeups">
      <div className="flex flex-wrap items-center gap-2">
        <Icon name="edit_calendar" size={20} className="text-on-surface-variant" />
        <h2 id="dash-makeups" className="text-title-md font-semibold text-on-surface">{t("makeupsTitle")}</h2>
        <span className="badge badge--pending tabular-nums">{items.length}</span>
        {expiredCount ? <span className="badge badge--danger tabular-nums">{t("makeupsExpired", { count: expiredCount })}</span> : null}
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{t("makeupsHint")}</p>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {sorted.map((item) => (
          <li key={`${item.sessionId}:${item.studentId}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="flex flex-col gap-1">
              <span className="text-body-md text-on-surface">
                {item.studentName} · {locale === "ar" ? item.subject.nameAr : item.subject.nameEn} · {item.teacherName}
              </span>
              <span className="flex flex-wrap items-center gap-1.5 text-label-md text-on-surface-variant">
                <span className="tabular-nums">{when.format(item.scheduledStart)}</span>
                <span className={`badge ${item.reason === "STUDENT_ABSENT" ? "badge--pending" : "badge--danger"}`}>{tLifecycle(`state.${item.reason}`)}</span>
                <span className={`badge ${item.expired ? "badge--danger" : "badge--neutral"}`}>
                  {item.expired ? tLifecycle("state.MAKEUP_EXPIRED") : t("makeupsUntil", { date: day.format(new Date(`${item.lastDay}T00:00:00Z`)) })}
                </span>
              </span>
            </span>
            <Link className="btn btn-outline" href={`/admin/sessions/${item.sessionId}`}>{t("openSession")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ReopeningItem = { id: string; sessionId: string; createdAt: Date; studentName: string; teacherName: string };

/** Batch 5 (A8): teacher requests to submit an expired report; decided on the session page. Hidden when empty. */
export async function ReopeningRequestsCard({ items, timeZone, locale }: { items: ReopeningItem[]; timeZone: string; locale: string }) {
  if (!items.length) return null;
  const t = await getTranslations("adminDash");
  const when = localeDateTimeFormat(locale, { timeZone, weekday: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section className="z-card mb-4 rounded-xl border border-outline p-4 sm:p-6" aria-labelledby="dash-reopenings">
      <div className="flex items-center gap-2">
        <Icon name="lock_reset" size={20} className="text-on-surface-variant" />
        <h2 id="dash-reopenings" className="text-title-md font-semibold text-on-surface">{t("reopeningsTitle")}</h2>
        <span className="badge badge--pending tabular-nums">{items.length}</span>
      </div>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-body-md text-on-surface">
              {item.teacherName} · {item.studentName}
              <span className="ms-2 text-label-md text-on-surface-variant tabular-nums">{when.format(item.createdAt)}</span>
            </span>
            <Link className="btn btn-outline" href={`/admin/sessions/${item.sessionId}`}>{t("reviewRequest")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type ExpiredReportItem = { sessionId: string; studentId: string; studentName: string; teacherName: string; subject: { nameAr: string; nameEn: string }; scheduledStart: Date; attendanceConfirmed: boolean };

/**
 * Batch 5 (R16, A8): reports whose 7-day window closed with no report and no reopening request. Staff can
 * confirm attendance (the lesson is then deducted; teacher pay stays pending) or wait for a reopening request.
 */
export async function ExpiredReportsCard({ items, timeZone, locale }: { items: ExpiredReportItem[]; timeZone: string; locale: string }) {
  if (!items.length) return null;
  const t = await getTranslations("adminDash");
  const when = localeDateTimeFormat(locale, { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section className="z-card mb-4 rounded-xl border border-outline p-4 sm:p-6" aria-labelledby="dash-expired-reports">
      <div className="flex items-center gap-2">
        <Icon name="description" size={20} className="text-on-surface-variant" />
        <h2 id="dash-expired-reports" className="text-title-md font-semibold text-on-surface">{t("expiredReportsTitle")}</h2>
        <span className="badge badge--danger tabular-nums">{items.length}</span>
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{t("expiredReportsHint")}</p>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {items.map((item) => (
          <li key={`${item.sessionId}:${item.studentId}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-body-md text-on-surface">
              {item.teacherName} · {item.studentName} · {locale === "ar" ? item.subject.nameAr : item.subject.nameEn}
              <span className="ms-2 text-label-md text-on-surface-variant tabular-nums">{when.format(item.scheduledStart)}</span>
              {item.attendanceConfirmed ? <span className="badge badge--info ms-2">{t("attendanceConfirmed")}</span> : null}
            </span>
            <Link className="btn btn-outline" href={`/admin/sessions/${item.sessionId}`}>{t("openSession")}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

type AdminPayItem = { id: string; kind: "GROUP_PARTIAL_ATTENDANCE" | "PAYROLL_RECONCILIATION_REQUIRED"; createdAt: Date; sessionId: string | null };

/** Batch 5 (A6, A9): Admin-only pay decisions — partial group compensation and payroll reconciliation. */
export async function AdminPayItemsCard({ items, timeZone, locale }: { items: AdminPayItem[]; timeZone: string; locale: string }) {
  if (!items.length) return null;
  const t = await getTranslations("adminDash");
  const when = localeDateTimeFormat(locale, { timeZone, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  return (
    <section className="z-card mb-4 rounded-xl border border-outline p-4 sm:p-6" aria-labelledby="dash-pay-items">
      <div className="flex items-center gap-2">
        <Icon name="payments" size={20} className="text-on-surface-variant" />
        <h2 id="dash-pay-items" className="text-title-md font-semibold text-on-surface">{t("payItemsTitle")}</h2>
        <span className="badge badge--pending tabular-nums">{items.length}</span>
      </div>
      <p className="mt-1 text-body-sm text-on-surface-variant">{t("payItemsHint")}</p>
      <ul className="mt-2 flex flex-col divide-y divide-outline-variant">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-body-md text-on-surface">
              {t(`payItems.${item.kind}`)}
              <span className="ms-2 text-label-md text-on-surface-variant tabular-nums">{when.format(item.createdAt)}</span>
            </span>
            <span className="flex gap-2">
              {item.sessionId ? <Link className="btn btn-outline" href={`/admin/sessions/${item.sessionId}`}>{t("openSession")}</Link> : null}
              <Link className="btn btn-outline" href="/admin/payroll">{t("openPayroll")}</Link>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Free Trial queue for Admin and Supervisor; every row opens the trial management page. */
export async function TrialQueueCard({ requests, upcoming, needDecision, children }: { requests: number; upcoming: number; needDecision: number; children?: React.ReactNode }) {
  const t = await getTranslations("adminDash");
  return (
    <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby="dash-trials">
      <h2 id="dash-trials" className="text-title-md font-semibold text-on-surface-variant">{t("trialsTitle")}</h2>
      <ul className="mt-2 -mx-2 flex flex-col">
        <ActionRow href="/admin/trials" icon="person_add" label={t("trialRequests")} count={requests} tone="pending" />
        <ActionRow href="/admin/trials" icon="rule" label={t("trialsNeedDecision")} count={needDecision} tone="danger" />
        <ActionRow href="/admin/trials" icon="event_available" label={t("trialsUpcoming")} count={upcoming} tone="info" />
      </ul>
      {children}
    </section>
  );
}

export async function TodayCard({ sessions, now }: { sessions: OpsSession[]; now: Date }) {
  const t = await getTranslations("adminDash");
  const live = sessions.filter((session) => session.status === "SCHEDULED" && session.scheduledStart <= now && session.scheduledEnd > now).length;
  const upcoming = sessions.filter((session) => session.status === "SCHEDULED" && session.scheduledStart > now).length;
  const done = sessions.filter((session) => session.status === "COMPLETED").length;
  return (
    <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby="dash-today">
      <h2 id="dash-today" className="text-title-md font-semibold text-on-surface-variant">{t("todayTitle")}</h2>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="text-display-hero font-bold leading-none text-primary tabular-nums">{sessions.length}</span>
        <span className="text-body-md text-on-surface-variant">{t("kpiTodaySessionsUnit")}</span>
      </p>
      <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-outline-variant pt-4">
        <div>
          <dt className="flex items-center gap-1.5 text-label-sm text-on-surface-variant">
            <span className={`h-2 w-2 rounded-full ${live ? "bg-secondary badge-dot--pulse" : "bg-outline-variant"}`} aria-hidden="true" />
            {t("liveNow")}
          </dt>
          <dd className="text-headline-sm font-semibold text-on-surface tabular-nums">{live}</dd>
        </div>
        <div>
          <dt className="text-label-sm text-on-surface-variant">{t("upcoming")}</dt>
          <dd className="text-headline-sm font-semibold text-on-surface tabular-nums">{upcoming}</dd>
        </div>
        <div>
          <dt className="text-label-sm text-on-surface-variant">{t("done")}</dt>
          <dd className="text-headline-sm font-semibold text-on-surface tabular-nums">{done}</dd>
        </div>
      </dl>
    </section>
  );
}

