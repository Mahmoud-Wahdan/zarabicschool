"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";

import WhatsAppPhoneLink from "../../_components/ui/whatsapp-phone-link";
import { rangeFromInputs, rangeToInputs } from "../../../lib/schedules/form-times";
import { localeDateTimeFormat } from "../../../lib/schedules/display";
import { useApiError } from "../../_components/ui/use-api-error";

type TrialReport = {
  id: string;
  status: string;
  attendanceOutcome: string;
  summary: string;
  homework: string;
  rejectionReason: string | null;
  submittedAt: string;
};
type TrialSession = {
  id: string;
  status: string;
  cancelledAt: string | null;
  completedAt: string | null;
  sessionStudent: {
    session: {
      id: string;
      scheduledStart: string;
      scheduledEnd: string;
      timezone: string;
      status: string;
      teacherId: string;
      teacher: { user: { displayName: string } };
      subjectId: string;
      subject: { nameAr: string; nameEn: string };
      zoomJoinUrl: string;
      zoomHostUrl: string | null;
      reports: TrialReport[];
    };
  };
};
type TrialEvent = { id: string; eventType: string; reason: string | null; createdAt: string };
type TrialRequest = {
  id: string;
  preferredStartAt: string;
  timezone: string;
  status: string;
  decisionReason: string | null;
};
type TrialRecord = {
  id: string;
  studentId: string;
  source: string;
  status: string;
  grantReason: string | null;
  createdAt: string;
  student: { id: string; user: { displayName: string; phone: string | null } };
  bookingRequests: TrialRequest[];
  trialSessions: TrialSession[];
  events: TrialEvent[];
};
type TeacherOption = {
  id: string;
  displayName: string;
  subjects: { id: string; nameAr: string; nameEn: string }[];
};
type Conversion = { studentId: string; confirmedAt: string };
type Filter =
  | "ALL"
  | "AVAILABLE"
  | "PENDING"
  | "SCHEDULED"
  | "AWAITING_SUBMISSION"
  | "AWAITING_APPROVAL"
  | "COMPLETED"
  | "CANCELLED"
  | "REVIEW_REQUIRED"
  | "FOLLOW_UP"
  | "CONVERTED";
type Props = {
  initialItems: TrialRecord[];
  initialCursor: string | null;
  teachers: TeacherOption[];
  conversions: Conversion[];
  role: "ADMIN" | "SUPERVISOR";
  timeZone: string;
  now: string;
};
type ScheduleTarget = { studentName: string; entitlementId: string; requestId: string | null; preferredStartAt: string | null; session: TrialSession["sessionStudent"]["session"] | null };

export default function TrialManagementPanel({
  initialItems,
  initialCursor,
  teachers,
  conversions,
  role,
  timeZone,
  now,
}: Props) {
  const apiError = useApiError();
  const t = useTranslations("trialManagementUI");
  const locale = useLocale();
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [cursor, setCursor] = useState(initialCursor);
  // A server refresh brings new initial rows: adopt them during render (React's
  // "adjusting state when a prop changes" pattern) instead of in an effect.
  const [adopted, setAdopted] = useState({ initialItems, initialCursor });
  if (adopted.initialItems !== initialItems || adopted.initialCursor !== initialCursor) {
    setAdopted({ initialItems, initialCursor });
    setItems(initialItems);
    setCursor(initialCursor);
  }
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [scheduleTarget, setScheduleTarget] = useState<ScheduleTarget | null>(null);
  const scheduleFormRef = useRef<HTMLFormElement>(null);

useEffect(() => {
  if (scheduleTarget) {
    scheduleFormRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }
}, [scheduleTarget]);
  const [scheduleValues, setScheduleValues] = useState({ teacherId: "", subjectId: "", start: "", end: "", zoomJoinUrl: "", zoomHostUrl: "", assignmentOverrideReason: "", rescheduleOverrideReason: "" });
  // B5-02: shown once the server says an Admin override reason is needed (that code is only ever sent to an Admin).
  const [rescheduleOverrideNeeded, setRescheduleOverrideNeeded] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [revisionTarget, setRevisionTarget] = useState<string | null>(null);
  const [revisionReason, setRevisionReason] = useState("");
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const [dispositionTarget, setDispositionTarget] = useState<{ entitlementId: string; action: "CLOSE" | "GRANT_ADDITIONAL" } | null>(null);
  const [dispositionReason, setDispositionReason] = useState("");
  const availableConversions = useMemo(() => new Map(conversions.map((item) => [item.studentId, item])), [conversions]);
  const eventLabels: Record<string, string> = {
    ENTITLEMENT_GRANTED: t("events.ENTITLEMENT_GRANTED"),
    BOOKING_REQUESTED: t("events.BOOKING_REQUESTED"),
    BOOKING_APPROVED: t("events.BOOKING_APPROVED"),
    BOOKING_DECLINED: t("events.BOOKING_DECLINED"),
    SESSION_SCHEDULED: t("events.SESSION_SCHEDULED"),
    SESSION_RESCHEDULED: t("events.SESSION_RESCHEDULED"),
    SESSION_CANCELLED: t("events.SESSION_CANCELLED"),
    REPORT_APPROVED: t("events.REPORT_APPROVED"),
    NO_SHOW_CLOSED: t("events.NO_SHOW_CLOSED"),
    ADDITIONAL_OPPORTUNITY_GRANTED: t("events.ADDITIONAL_OPPORTUNITY_GRANTED"),
    CONVERSION_CONFIRMED: t("events.CONVERSION_CONFIRMED"),
  };

  const filteredItems = items.filter((item) => {
    const request = item.bookingRequests[0];
    const trial = item.trialSessions[0];
    const session = trial?.sessionStudent.session;
    const report = session?.reports[0];
    const conversion = role === "ADMIN" ? availableConversions.get(item.studentId) : undefined;
    const ended = session ? new Date(session.scheduledEnd).getTime() <= new Date(now).getTime() : false;
    const matchesFilter = filter === "ALL"
      || (filter === "AVAILABLE" && item.status === "AVAILABLE")
      || (filter === "PENDING" && request?.status === "PENDING")
      || (filter === "SCHEDULED" && trial?.status === "SCHEDULED")
      || (filter === "AWAITING_SUBMISSION" && trial?.status === "SCHEDULED" && ended && !report)
      || (filter === "AWAITING_APPROVAL" && report?.status === "SUBMITTED")
      || (filter === "COMPLETED" && trial?.status === "COMPLETED")
      || (filter === "CANCELLED" && trial?.status === "CANCELLED")
      || (filter === "REVIEW_REQUIRED" && (trial?.status === "REVIEW_REQUIRED" || item.status === "REVIEW_REQUIRED"))
      || (filter === "FOLLOW_UP" && trial?.status === "COMPLETED" && !conversion)
      || (filter === "CONVERTED" && Boolean(conversion));
    const term = search.trim().toLocaleLowerCase(locale);
    const searchable = `${item.student.user.displayName} ${item.student.user.phone ?? ""} ${session?.teacher.user.displayName ?? ""}`;
    return matchesFilter && (!term || searchable.toLocaleLowerCase(locale).includes(term));
  });

  function formatDate(value: string, withTime = true) {
    return localeDateTimeFormat(locale, {
      dateStyle: "medium",
      ...(withTime ? { timeStyle: "short" as const } : {}),
      timeZone,
    }).format(new Date(value));
  }

  function openSchedule(item: TrialRecord, request?: TrialRequest) {
    const trial = item.trialSessions[0];
    const session = trial?.sessionStudent.session ?? null;
    const preferred = request?.preferredStartAt ?? null;
    const existing = session ? rangeToInputs(session.scheduledStart, session.scheduledEnd, timeZone) : null;
    const start = existing?.start ?? (preferred ? rangeToInputs(preferred, preferred, timeZone).start : "");
 setScheduleTarget({
  studentName: item.student.user.displayName,
  entitlementId: item.id,
      requestId: request?.id ?? null,
      preferredStartAt: preferred,
      session,
    });
    setScheduleValues({
      teacherId: session?.teacherId ?? "",
      subjectId: session?.subjectId ?? "",
      start,
      end: existing?.end ?? "",
      zoomJoinUrl: session?.zoomJoinUrl ?? "",
      zoomHostUrl: session?.zoomHostUrl ?? "",
      assignmentOverrideReason: "",
      rescheduleOverrideReason: "",
    });
    setError("");
    setRescheduleOverrideNeeded(false);
    setFeedback("");
  }

  function subjectOptions(teacherId: string) {
    return teachers.find((teacher) => teacher.id === teacherId)?.subjects ?? [];
  }

  async function submitSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scheduleTarget || saving) return;
    
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const times = rangeFromInputs(scheduleValues.start, scheduleValues.end, timeZone, scheduleTarget.session
        ? { start: scheduleTarget.session.scheduledStart, end: scheduleTarget.session.scheduledEnd }
        : undefined);
      let url: string;
      let method: "PATCH" | "POST";
      let body: Record<string, string>;
      if (scheduleTarget.session) {
        url = `/api/sessions/${scheduleTarget.session.id}`;
        method = "PATCH";
        body = {
          scheduledStart: times.start,
          scheduledEnd: times.end,
          timezone: timeZone,
          teacherId: scheduleValues.teacherId,
          subjectId: scheduleValues.subjectId,
          zoomJoinUrl: scheduleValues.zoomJoinUrl,
          zoomHostUrl: scheduleValues.zoomHostUrl,
          ...(scheduleValues.assignmentOverrideReason.trim()
            ? { assignmentOverrideReason: scheduleValues.assignmentOverrideReason.trim() }
            : {}),
          ...(scheduleValues.rescheduleOverrideReason.trim()
            ? { rescheduleOverrideReason: scheduleValues.rescheduleOverrideReason.trim() }
            : {}),
        };
      } else {
        url = scheduleTarget.requestId
          ? `/api/admin/trial-requests/${scheduleTarget.requestId}/schedule`
          : "/api/admin/trials";
        method = "POST";
        body = {
          ...(scheduleTarget.requestId ? {} : { action: "SCHEDULE", entitlementId: scheduleTarget.entitlementId }),
          teacherId: scheduleValues.teacherId,
          subjectId: scheduleValues.subjectId,
          scheduledStart: times.start,
          scheduledEnd: times.end,
          timezone: timeZone,
          zoomJoinUrl: scheduleValues.zoomJoinUrl,
          zoomHostUrl: scheduleValues.zoomHostUrl,
          ...(scheduleValues.assignmentOverrideReason.trim()
            ? { assignmentOverrideReason: scheduleValues.assignmentOverrideReason.trim() }
            : {}),
        };
      }
      const response = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
     if (!response.ok) {
  const code = payload?.error?.code;
  // B5-02: the reschedule window's last day is an academy-local calendar date (no clock time).
  const windowDate = typeof payload?.error?.windowLastDay === "string"
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${payload.error.windowLastDay}T00:00:00Z`))
    : "";
  if (code === "RESCHEDULE_OVERRIDE_REASON_REQUIRED") setRescheduleOverrideNeeded(true);

  setError(
    code === "STUDENT_NOT_ASSIGNED_TO_TEACHER_SUBJECT"
      ? t("assignmentOverrideRequired")
      : code === "TEACHER_TIME_CONFLICT"
        ? t("errors.TEACHER_TIME_CONFLICT")
        : code === "RESCHEDULE_WINDOW_EXCEEDED" || code === "RESCHEDULE_OVERRIDE_REASON_REQUIRED"
          ? t(`errors.${code}`, { date: windowDate, timeZone: payload?.error?.timeZone ?? "" })
          : apiError(payload, t("requestFailed"))
  );

  return;
}
      setFeedback(t(scheduleTarget.session ? "sessionUpdated" : "scheduled"));
      setScheduleTarget(null);
      router.refresh();
      if (payload.data && !scheduleTarget.session && !scheduleTarget.requestId) {
        setItems((current) => current.map((item) => item.id === scheduleTarget.entitlementId ? { ...item, status: "SCHEDULED" } : item));
      }
    } catch {
      setError(t("requestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function submitRequestRejection(event: React.FormEvent<HTMLFormElement>, requestId: string) {
    event.preventDefault();
    if (!rejectReason.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trial-requests/${requestId}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "DECLINE", decisionReason: rejectReason.trim() }),
      });
      if (!response.ok) {
        setError(t("requestFailed"));
        return;
      }
      setFeedback(t("requestRejected"));
      setRejectTarget(null);
      setRejectReason("");
      router.refresh();
    } catch {
      setError(t("requestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function reviewReport(reportId: string, action: "APPROVE" | "REJECT", reason?: string) {
    if (saving || (action === "REJECT" && !reason?.trim())) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/reports/${reportId}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, ...(action === "REJECT" ? { rejectionReason: reason?.trim() } : {}) }),
      });
      if (!response.ok) {
        setError(t("requestFailed"));
        return;
      }
      setFeedback(t(action === "APPROVE" ? "reportApproved" : "revisionRequested"));
      setRevisionTarget(null);
      setRevisionReason("");
      router.refresh();
    } catch {
      setError(t("requestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function cancelSession(sessionId: string) {
    if (!cancelConfirmed || !cancelReason.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/sessions/${sessionId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "CANCELLED", cancellationReason: cancelReason.trim() }),
      });
      if (!response.ok) {
        setError(t("requestFailed"));
        return;
      }
      setFeedback(t("sessionCancelled"));
      setCancelTarget(null);
      setCancelReason("");
      setCancelConfirmed(false);
      router.refresh();
    } catch {
      setError(t("requestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function disposeNoShow(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dispositionTarget || !dispositionReason.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trials/${dispositionTarget.entitlementId}/disposition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: dispositionTarget.action, reason: dispositionReason.trim() }),
      });
      if (!response.ok) {
        setError(t("requestFailed"));
        return;
      }
      setFeedback(t(dispositionTarget.action === "CLOSE" ? "trialClosed" : "additionalAuthorized"));
      setDispositionTarget(null);
      setDispositionReason("");
      router.refresh();
    } catch {
      setError(t("requestFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/trials?cursor=${encodeURIComponent(cursor)}`);
      const payload = await response.json();
      if (!response.ok) {
        setError(t("requestFailed"));
        return;
      }
      setItems((current) => [...current, ...payload.data]);
      setCursor(payload.nextCursor ?? null);
    } catch {
      setError(t("requestFailed"));
    } finally {
      setLoadingMore(false);
    }
  }

  const filterOptions: Filter[] = role === "ADMIN"
    ? ["ALL", "AVAILABLE", "PENDING", "SCHEDULED", "AWAITING_SUBMISSION", "AWAITING_APPROVAL", "COMPLETED", "CANCELLED", "REVIEW_REQUIRED", "FOLLOW_UP", "CONVERTED"]
    : ["ALL", "AVAILABLE", "PENDING", "SCHEDULED", "AWAITING_SUBMISSION", "AWAITING_APPROVAL", "COMPLETED", "CANCELLED", "REVIEW_REQUIRED"];

  return <div className="space-y-5">
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <label className="block w-full max-w-xl">
        <span className="mb-1 block text-label-sm text-on-surface-variant">{t("search")}</span>
        <input type="search" aria-label={t("search")} value={search} onChange={(event) => setSearch(event.target.value)} className="z-input w-full" />
      </label>
      <p className="text-body-sm text-on-surface-variant">{t("showing", { count: filteredItems.length })}</p>
    </div>
    <nav aria-label={t("filters.label")} className="flex gap-2 overflow-x-auto pb-2">
      {filterOptions.map((option) => <button
        key={option}
        type="button"
        aria-pressed={filter === option}
        onClick={() => setFilter(option)}
        className={`shrink-0 rounded-full border px-3 py-2 text-label-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${filter === option ? "border-primary bg-primary text-on-primary" : "border-outline-variant bg-surface text-on-surface"}`}
      >{t(`filters.${option.toLowerCase()}`)}</button>)}
    </nav>
    {feedback ? <p role="status" className="text-body-sm text-success">{feedback}</p> : null}
    {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
    {scheduleTarget ? <form   ref={scheduleFormRef} onSubmit={submitSchedule} className="z-card grid gap-3 rounded-xl p-4 sm:grid-cols-2 lg:grid-cols-3">
     <h2 className="font-semibold text-primary sm:col-span-2 lg:col-span-3">
  {t(scheduleTarget.session ? "rescheduleTitle" : "scheduleTitle")}
  {" — "}
  {scheduleTarget.studentName}
</h2>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("teacher")}
        <select required value={scheduleValues.teacherId} onChange={(event) => {
          const teacherId = event.target.value;
          setScheduleValues((current) => ({ ...current, teacherId, subjectId: subjectOptions(teacherId)[0]?.id ?? "" }));
        }} className="z-input">
          <option value="">{t("selectTeacher")}</option>
          {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("subject")}
        <select required value={scheduleValues.subjectId} onChange={(event) => setScheduleValues((current) => ({ ...current, subjectId: event.target.value }))} className="z-input">
          <option value="">{t("selectSubject")}</option>
          {subjectOptions(scheduleValues.teacherId).map((subject) => <option key={subject.id} value={subject.id}>{locale === "ar" ? subject.nameAr : subject.nameEn}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("start")}
        <input required type="datetime-local" value={scheduleValues.start} onChange={(event) => setScheduleValues((current) => ({ ...current, start: event.target.value }))} className="z-input" />
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("end")}
        <input required type="datetime-local" value={scheduleValues.end} onChange={(event) => setScheduleValues((current) => ({ ...current, end: event.target.value }))} className="z-input" />
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("zoomLink")}
        <input required type="url" dir="ltr" value={scheduleValues.zoomJoinUrl} onChange={(event) => setScheduleValues((current) => ({ ...current, zoomJoinUrl: event.target.value }))} className="z-input" />
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("zoomHostLink")}
        <input type="url" dir="ltr" value={scheduleValues.zoomHostUrl} onChange={(event) => setScheduleValues((current) => ({ ...current, zoomHostUrl: event.target.value }))} className="z-input" />
      </label>
      <label className="grid gap-1 text-label-sm text-on-surface-variant sm:col-span-2 lg:col-span-3">{t("assignmentOverrideReason")}
        <textarea maxLength={1000} value={scheduleValues.assignmentOverrideReason} onChange={(event) => setScheduleValues((current) => ({ ...current, assignmentOverrideReason: event.target.value }))} className="z-input min-h-20" />
      </label>
      {rescheduleOverrideNeeded ? (
        <label className="grid gap-1 text-label-sm text-on-surface-variant sm:col-span-2 lg:col-span-3">{t("rescheduleOverrideReason")}
          <textarea required maxLength={1000} value={scheduleValues.rescheduleOverrideReason} onChange={(event) => setScheduleValues((current) => ({ ...current, rescheduleOverrideReason: event.target.value }))} className="z-input min-h-20" />
        </label>
      ) : null}
      <p className="text-label-sm text-on-surface-variant sm:col-span-2 lg:col-span-3">{t("timeZone", { zone: timeZone })}</p>
      <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={saving || !teachers.length} className="btn btn-primary disabled:cursor-not-allowed disabled:opacity-60">{saving ? t("saving") : t("saveSchedule")}</button>
        <button type="button" disabled={saving} onClick={() => setScheduleTarget(null)} className="btn btn-outline">{t("close")}</button>
      </div>
    </form> : null}
    {filteredItems.length ? <ul className="space-y-3">
      {filteredItems.map((item) => {
        const request = item.bookingRequests[0];
        const trial = item.trialSessions[0];
        const session = trial?.sessionStudent.session;
        const report = session?.reports[0];
        const conversion = role === "ADMIN" ? availableConversions.get(item.studentId) : undefined;
        const awaitingSubmission = Boolean(session && trial?.status === "SCHEDULED" && !report && new Date(session.scheduledEnd).getTime() <= new Date(now).getTime());
        const cancellationRequested = cancelTarget === session?.id;
        const rejectionRequested = rejectTarget === request?.id;
        const revisionRequested = revisionTarget === report?.id;
        const dispositionRequested = dispositionTarget?.entitlementId === item.id;
        return <li key={item.id} className="z-card rounded-xl p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words font-semibold text-primary">{item.student.user.displayName}</h2>
              <p className="mt-1 text-label-sm text-on-surface-variant">{t(`sources.${item.source}`)} · {t(`statuses.${item.status}`)}</p>
            </div>
            {item.student.user.phone ? <WhatsAppPhoneLink phone={item.student.user.phone} label={t("contactStudent", { name: item.student.user.displayName })} /> : null}
          </div>
          {item.grantReason ? <p className="mt-2 text-body-sm text-on-surface-variant">{item.grantReason}</p> : null}
          {request ? <p className="mt-3 text-body-sm">{t("request")}: {t(`statuses.${request.status}`)} · {t("preferredTime")}: {formatDate(request.preferredStartAt)}</p> : null}
          {request?.decisionReason ? <p className="mt-1 text-body-sm text-on-surface-variant">{request.decisionReason}</p> : null}
          {request?.status === "PENDING" ? <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => openSchedule(item, request)} className="btn btn-primary">{t("schedule")}</button>
            <button type="button" onClick={() => { setRejectTarget(rejectionRequested ? null : request.id); setRejectReason(""); }} className="btn btn-outline">{t("rejectRequest")}</button>
          </div> : null}
          {rejectionRequested ? <form onSubmit={(event) => void submitRequestRejection(event, request.id)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("rejectionReason")}
              <textarea required minLength={1} maxLength={1000} value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} className="z-input min-h-20" />
            </label>
            <button type="submit" disabled={saving || !rejectReason.trim()} className="btn btn-outline self-end disabled:opacity-60">{t("confirmReject")}</button>
          </form> : null}
          {item.status === "AVAILABLE" && request?.status !== "PENDING" ? <button type="button" onClick={() => openSchedule(item)} className="btn btn-primary mt-3">{t("directSchedule")}</button> : null}
          {session ? <section className="mt-4 border-t border-outline-variant pt-3">
            <h3 className="font-medium text-primary">{t("scheduledSession")} · {t(`statuses.${trial?.status ?? session.status}`)}</h3>
            <p className="mt-1 text-body-sm">{formatDate(session.scheduledStart)} – {formatDate(session.scheduledEnd)} · {session.timezone}</p>
            <p className="mt-1 text-body-sm">{t("teacher")}: {session.teacher.user.displayName} · {t("subject")}: {locale === "ar" ? session.subject.nameAr : session.subject.nameEn}</p>
            <p className="mt-1 text-body-sm"><a className="text-secondary underline underline-offset-2" href={session.zoomJoinUrl} target="_blank" rel="noreferrer">{t("openZoom")}</a></p>
            {report ? <div className="mt-3 rounded-lg bg-surface-container p-3">
              <h4 className="font-medium">{t("report")}: {t(`statuses.${report.status}`)}</h4>
              <p className="mt-1 text-body-sm">{t("attendance")}: {t(`attendanceValues.${report.attendanceOutcome.toLowerCase()}`)}</p>
              <p className="mt-1 whitespace-pre-wrap text-body-sm">{report.summary}</p>
              <p className="mt-1 whitespace-pre-wrap text-body-sm text-on-surface-variant">{t("homework")}: {report.homework}</p>
              {report.rejectionReason ? <p className="mt-1 text-body-sm text-error">{report.rejectionReason}</p> : null}
              {report.status === "SUBMITTED" ? <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={saving} onClick={() => void reviewReport(report.id, "APPROVE")} className="btn btn-primary disabled:opacity-60">{t("approveReport")}</button>
                <button type="button" onClick={() => { setRevisionTarget(revisionRequested ? null : report.id); setRevisionReason(""); }} className="btn btn-outline">{t("requestRevision")}</button>
              </div> : null}
              {revisionRequested ? <form onSubmit={(event) => { event.preventDefault(); void reviewReport(report.id, "REJECT", revisionReason); }} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
                <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("revisionReason")}
                  <textarea required minLength={2} maxLength={1000} value={revisionReason} onChange={(event) => setRevisionReason(event.target.value)} className="z-input min-h-20" />
                </label>
                <button type="submit" disabled={saving || revisionReason.trim().length < 2} className="btn btn-outline self-end disabled:opacity-60">{t("confirmRevision")}</button>
              </form> : null}
            </div> : awaitingSubmission ? <p className="mt-3 text-body-sm text-on-surface-variant">{t("awaitingReport")}</p> : null}
            {trial?.status === "SCHEDULED" && !report ? <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => openSchedule(item)} className="btn btn-outline">{t("rescheduleOrUpdate")}</button>
              <button type="button" onClick={() => { setCancelTarget(cancellationRequested ? null : session.id); setCancelReason(""); setCancelConfirmed(false); }} className="btn btn-outline">{t("cancelSession")}</button>
            </div> : null}
            {cancellationRequested ? <form onSubmit={(event) => { event.preventDefault(); void cancelSession(session.id); }} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("cancellationReason")}
                <textarea required minLength={1} maxLength={1000} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} className="z-input min-h-20" />
              </label>
              <div className="grid gap-2 self-end">
                <label className="flex items-start gap-2 text-label-sm"><input type="checkbox" checked={cancelConfirmed} onChange={(event) => setCancelConfirmed(event.target.checked)} className="mt-1 h-4 w-4 accent-secondary" />{t("confirmCancellation")}</label>
                <button type="submit" disabled={saving || !cancelReason.trim() || !cancelConfirmed} className="btn btn-outline disabled:opacity-60">{t("confirmCancel")}</button>
              </div>
            </form> : null}
          </section> : null}
          {trial?.status === "REVIEW_REQUIRED" && item.status === "REVIEW_REQUIRED" ? <section className="mt-4 border-t border-outline-variant pt-3">
            <h3 className="font-medium text-primary">{t("reviewRequired")}</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={() => { setDispositionTarget({ entitlementId: item.id, action: "CLOSE" }); setDispositionReason(""); }} className="btn btn-outline">{t("closeNoShow")}</button>
              {role === "ADMIN" ? <button type="button" onClick={() => { setDispositionTarget({ entitlementId: item.id, action: "GRANT_ADDITIONAL" }); setDispositionReason(""); }} className="btn btn-primary">{t("grantAdditional")}</button> : null}
            </div>
            {dispositionRequested ? <form onSubmit={(event) => void disposeNoShow(event)} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
              <label className="grid gap-1 text-label-sm text-on-surface-variant">{t("decisionReason")}
                <textarea required minLength={1} maxLength={1000} value={dispositionReason} onChange={(event) => setDispositionReason(event.target.value)} className="z-input min-h-20" />
              </label>
              <button type="submit" disabled={saving || !dispositionReason.trim()} className="btn btn-outline self-end disabled:opacity-60">{t("confirmDecision")}</button>
            </form> : null}
          </section> : null}
          {role === "ADMIN" && trial?.status === "COMPLETED" ? <p className="mt-3 text-body-sm">
            {conversion ? `${t("conversionConfirmed")} · ${formatDate(conversion.confirmedAt)}` : t("followUpRequired")}
          </p> : null}
          {role === "ADMIN" && conversion && trial?.status !== "COMPLETED" ? <p className="mt-3 text-body-sm">{t("conversionConfirmed")} · {formatDate(conversion.confirmedAt)}</p> : null}
          {trial?.status === "CANCELLED" ? <p className="mt-3 text-body-sm text-on-surface-variant">{t("sessionCancelled")}</p> : null}
          {item.events.length ? <details className="mt-3 border-t border-outline-variant pt-3">
            <summary className="cursor-pointer rounded-sm text-label-sm font-semibold text-secondary underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">{t("eventHistory")}</summary>
            <ul className="mt-2 space-y-1">
              {item.events.map((event) => <li key={event.id} className="text-label-sm text-on-surface-variant">{eventLabels[event.eventType] ?? event.eventType} · {formatDate(event.createdAt)}{event.reason ? ` · ${event.reason}` : ""}</li>)}
            </ul>
          </details> : null}
        </li>;
      })}
    </ul> : <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{t("empty")}</p>}
    {cursor ? <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="btn btn-outline disabled:opacity-60">{loadingMore ? t("loading") : t("loadMore")}</button> : null}
  </div>;
}
