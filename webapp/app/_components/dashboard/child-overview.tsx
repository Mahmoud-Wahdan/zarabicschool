import { getTranslations } from "next-intl/server";

import { Link } from "../../../i18n/navigation";
import { joinWindowState } from "../../../lib/config/session-join";
import SessionJoinLink from "../session-join-link";
import { localeDateTimeFormat } from "../../../lib/schedules/display";

type Overview = {
  studentId: string;
  nextSession: {
    id: string;
    scheduledStart: Date;
    scheduledEnd: Date;
    subject: { nameAr: string; nameEn: string };
    teacher: { user: { displayName: string } };
  } | null;
  package: { state: "ACTIVE" | "ENDED" | "NONE"; remaining: number };
  attendance: { attended: number; absent: number };
  pendingInvoices: number | null;
  /** Batch 5: lessons held for makeups and the makeups already booked. */
  makeups: { held: number; upcoming: { id: string; scheduledStart: Date; subject: { nameAr: string; nameEn: string } }[] };
};

const packageTone = { ACTIVE: "badge--success", ENDED: "badge--danger", NONE: "badge--neutral" } as const;

/**
 * One child's next steps (owner, 2026-12-06): next class + join, package and remaining
 * sessions, recent attendance, objectives, and unpaid invoices only when `pendingInvoices`
 * is not null (the caller applies the finance wall). Used by the Guardian (per child) and
 * the Student (self) homes. `showPackage` is false for a student behind the finance wall.
 */
export default async function ChildOverview({
  overview,
  name,
  objectives,
  now,
  timeZone,
  locale,
  joinWindowMinutes,
  links,
  showPackage = true,
}: {
  overview: Overview;
  name?: string;
  objectives: string | null;
  now: Date;
  timeZone: string;
  locale: string;
  joinWindowMinutes: number;
  links: { reports: string; schedule: string; invoices?: string };
  showPackage?: boolean;
}) {
  const t = await getTranslations("dashboard.family");
  const dateLocale = locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
  const when = localeDateTimeFormat(dateLocale, { timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const next = overview.nextSession;
  const state = next ? joinWindowState(next.scheduledStart, next.scheduledEnd, now, joinWindowMinutes) : null;
  const headingId = `child-${overview.studentId}`;

  return (
    <section className="z-card flex flex-col rounded-xl p-4 sm:p-6" aria-labelledby={headingId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="text-title-md font-semibold text-on-surface">{name ?? t("overviewTitle")}</h2>
        {showPackage ? <span className={`badge ${packageTone[overview.package.state]}`}>{t(`package.${overview.package.state}`)}</span> : null}
      </div>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-label-md text-on-surface-variant">{t("nextClass")}</p>
          {next ? (
            <>
              <p className="text-title-md font-semibold text-primary">{locale === "ar" ? next.subject.nameAr : next.subject.nameEn}</p>
              <p className="text-body-sm text-on-surface tabular-nums">{when.format(next.scheduledStart)}</p>
              <p className="text-body-sm text-on-surface-variant">{t("withTeacher", { name: next.teacher.user.displayName })}</p>
            </>
          ) : (
            <p className="text-body-md text-on-surface-variant">{t("noNext")}</p>
          )}
        </div>
        {next && state ? (
          <div className="shrink-0">
            <SessionJoinLink windowMinutes={joinWindowMinutes} sessionId={next.id} state={state} label={t("joinClass")} />
          </div>
        ) : null}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2 border-t border-outline-variant pt-3 text-body-sm sm:grid-cols-2">
        {showPackage ? <div>
          <p className={overview.package.state === "ACTIVE" && overview.package.remaining > 0 ? "font-semibold text-on-surface" : "font-semibold text-error"}>
            {t("remaining", { count: overview.package.remaining })}
          </p>
          {overview.package.state !== "ACTIVE" || overview.package.remaining <= 0 ? (
            <p className="text-label-sm text-on-surface-variant">{t("renewHint")}</p>
          ) : null}
        </div> : null}
        <p className="text-on-surface-variant tabular-nums">{t("attendance", overview.attendance)}</p>
      </div>

      {/* Batch 5 (E2, §8): makeup entitlements — the lessons held for makeups and the makeups already booked. */}
      {(showPackage && overview.makeups.held > 0) || overview.makeups.upcoming.length > 0 ? (
        <div className="mt-3 flex flex-col gap-1 text-body-sm">
          {showPackage && overview.makeups.held > 0 ? <p className="font-semibold text-on-surface">{t("makeupsHeld", { count: overview.makeups.held })}</p> : null}
          {overview.makeups.upcoming.map((makeup) => (
            <p key={makeup.id} className="text-on-surface-variant">
              {t("makeupBooked")}: {locale === "ar" ? makeup.subject.nameAr : makeup.subject.nameEn} · <span className="tabular-nums">{when.format(makeup.scheduledStart)}</span>
            </p>
          ))}
        </div>
      ) : null}

      {objectives ? (
        <div className="mt-3">
          <h3 className="text-label-md font-semibold text-on-surface">{t("objectivesTitle")}</h3>
          <p dir="auto" className="mt-1 whitespace-pre-line text-body-sm text-on-surface-variant line-clamp-4">{objectives}</p>
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
        <Link href={links.schedule} className="btn btn-outline">{t("schedule")}</Link>
        <Link href={links.reports} className="btn btn-outline">{t("reports")}</Link>
        {links.invoices && overview.pendingInvoices !== null ? (
          <Link href={links.invoices} className={`btn ${overview.pendingInvoices > 0 ? "btn-primary" : "btn-soft"}`}>
            {t("invoices", { count: overview.pendingInvoices })}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
