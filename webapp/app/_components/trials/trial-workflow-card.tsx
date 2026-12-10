"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "../../../i18n/navigation";
import { joinWindowState } from "../../../lib/config/session-join";
import type { TrialDashboardEntry } from "../../../lib/trials/dashboard";
import SessionRequestForm from "../session-request-form";
import TrialRequestForm from "./trial-request-form";
import { localeDateTimeFormat } from "../../../lib/schedules/display";

export default function TrialWorkflowCard({
  entry,
  studentName,
  timeZone,
  now,
  joinWindowMinutes,
}: {
  entry: TrialDashboardEntry;
  studentName?: string;
  timeZone: string;
  now: string;
  joinWindowMinutes: number;
}) {
  const t = useTranslations("trial");
  const locale = useLocale();
  const entitlement = entry.entitlement;
  const request = entitlement?.bookingRequests[0];
  const trialSession = entitlement?.trialSessions[0];
  const session = trialSession?.sessionStudent.session;
  const currentStatus = entitlement?.status === "AVAILABLE"
    ? request?.status === "PENDING" || request?.status === "DECLINED"
      ? request.status
      : trialSession?.status === "CANCELLED" ? "CANCELLED" : "AVAILABLE"
    : entitlement?.status ?? "UNAVAILABLE";
  const dateFormat = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  });
  const formatDate = (value: string, zone = timeZone) => localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: zone,
  }).format(new Date(value));
  const joinState = session && trialSession?.status === "SCHEDULED" && session.status === "SCHEDULED"
    ? joinWindowState(new Date(session.scheduledStart), new Date(session.scheduledEnd), new Date(now), joinWindowMinutes)
    : null;

  return (
    <section className="z-card rounded-xl p-4 sm:p-5" aria-label={studentName ? `${t("title")} · ${studentName}` : t("title")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-title-md font-semibold text-primary">
          {t("title")}{studentName ? ` · ${studentName}` : ""}
        </h2>
        <span className="badge badge--neutral">{t(`statuses.${currentStatus}`)}</span>
      </div>
      {!entitlement ? (
        <p className="mt-2 text-body-sm text-on-surface-variant">
          {entry.eligible
            ? t("noEntitlement")
            : t(entry.eligibilityReason === "PAID_HISTORY" ? "ineligiblePaidHistory" : "ineligibleTrialHistory")}
        </p>
      ) : null}
      {request ? (
        <p className="mt-2 text-body-sm text-on-surface-variant">
          {t("preferredTime")}: {formatDate(request.preferredStartAt, request.timezone)}
        </p>
      ) : null}
      {session && trialSession?.status !== "CANCELLED" ? (
        <div className="mt-3 space-y-1 text-body-sm text-on-surface">
          <p>{t("teacher")}: {session.teacher.user.displayName}</p>
          <p>{t("subject")}: {locale === "ar" ? session.subject.nameAr : session.subject.nameEn}</p>
          <p>
            {t("confirmedTime")}: <time dateTime={session.scheduledStart}>{dateFormat.format(new Date(session.scheduledStart))}</time>
            {" – "}
            <time dateTime={session.scheduledEnd}>{dateFormat.format(new Date(session.scheduledEnd))}</time>
            {" "}<bdi>({timeZone})</bdi>
          </p>
          <p>{t("duration", { minutes: session.durationMinutes })}</p>
        </div>
      ) : null}
      {request?.status === "PENDING" ? (
        <p role="status" className="mt-3 text-body-sm text-secondary">{t("requestPending")}</p>
      ) : null}
      {entitlement?.status === "AVAILABLE" && request?.status !== "PENDING" ? (
        <TrialRequestForm studentId={entry.studentId} entitlementId={entitlement.id} initialTimeZone={timeZone} />
      ) : null}
      {joinState === "open" && session ? (
        <a
          href={`/api/sessions/${session.id}/join`}
          target="_blank"
          rel="noreferrer"
          className="btn btn-primary mt-3"
        >{t("join")}</a>
      ) : null}
      {joinState === "before" ? (
        <p className="mt-3 text-body-sm text-on-surface-variant">{t("joinBefore", { minutes: joinWindowMinutes })}</p>
      ) : null}
      {joinState === "after" ? (
        <p className="mt-3 text-body-sm text-on-surface-variant">{t("joinClosed")}</p>
      ) : null}
      {trialSession?.status === "SCHEDULED" && session ? <SessionRequestForm sessionId={session.id} /> : null}
      {trialSession?.status === "COMPLETED" ? (
        <div className="mt-3">
          <p className="text-body-sm text-on-surface-variant">{t("subscriptionFollowUp")}</p>
          <Link href="/contact" className="btn btn-outline mt-2">{t("contactForSubscription")}</Link>
        </div>
      ) : null}
      {trialSession?.completedAt ? (
        <p className="mt-2 text-label-sm text-on-surface-variant">{t("completedAt", { date: dateFormat.format(new Date(trialSession.completedAt)) })}</p>
      ) : null}
    </section>
  );
}
