"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useApiError } from "../ui/use-api-error";

import { wallClockInputToUtc } from "../../../lib/schedules/recurrence";

/**
 * Batch 5 session lifecycle actions (owner directive 2026-12-08 evening): teacher attendance, attendance
 * corrections, makeup booking, report reopening requests and decisions. Every control calls its real API;
 * the server enforces roles, windows and money rules and its error codes map to localized text here.
 * No form shows an amount, so the Supervisor's view stays finance-free.
 */

const triggerClass = "self-start rounded-lg border border-outline-variant px-3 py-1.5 text-label-md font-semibold text-primary hover:bg-surface-container-low";
const secondaryClass = "rounded-lg border border-outline-variant px-3 py-1.5 text-label-md";
const primaryClass = "cta-primary rounded-lg px-3 py-1.5 text-label-md disabled:opacity-50";
const panelClass = "flex flex-col gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest p-3";

type ErrorPayload = { error?: { code?: string; message?: string; windowLastDay?: string; timeZone?: string } };

function useAction() {
  const t = useTranslations("sessionLifecycle");
  const apiError = useApiError();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorCode, setErrorCode] = useState("");

  function errorText(payload: ErrorPayload, locale: string) {
    const code = payload.error?.code ?? "";
    const date = payload.error?.windowLastDay
      ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${payload.error.windowLastDay}T00:00:00Z`))
      : "";
    return t.has(`errors.${code}`) ? t(`errors.${code}`, { date, timeZone: payload.error?.timeZone ?? "" }) : apiError(payload, t("errors.generic"));
  }

  async function run(url: string, body: unknown, locale: string, doneKey: string): Promise<boolean> {
    setBusy(true);
    setMessage("");
    setErrorCode("");
    try {
      const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const payload = (await response.json().catch(() => ({}))) as ErrorPayload;
      if (!response.ok) {
        setErrorCode(payload.error?.code ?? "");
        setMessage(errorText(payload, locale));
        return false;
      }
      setMessage(t(doneKey));
      router.refresh();
      return true;
    } catch {
      setMessage(t("errors.generic"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { t, busy, message, errorCode, run };
}

function ReasonField({ id, label, value, onChange, required = true, minLength = 5 }: { id: string; label: string; value: string; onChange: (value: string) => void; required?: boolean; minLength?: number }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-label-md font-semibold text-primary">{label}</label>
      <textarea id={id} required={required} minLength={required ? minLength : undefined} maxLength={1000} rows={2} value={value} onChange={(event) => onChange(event.target.value)} className="z-input w-full" />
    </div>
  );
}

function Status({ message }: { message: string }) {
  return <p aria-live="polite" className="text-body-sm text-on-surface-variant">{message}</p>;
}

/** Record the teacher's attendance (A3). ABSENT makes the session MISSED and keeps the students' lessons. */
export function TeacherAttendanceForm({ sessionId, current, locale }: { sessionId: string; current: "PRESENT" | "ABSENT" | null; locale: string }) {
  const { t, busy, message, run } = useAction();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"PRESENT" | "ABSENT">(current === "ABSENT" ? "PRESENT" : "ABSENT");
  const [reason, setReason] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={triggerClass}>{t("teacher.open")}</button>;
  return (
    <form
      className={panelClass}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run(`/api/sessions/${sessionId}/teacher-attendance`, { status, reason }, locale, "teacher.done")) setOpen(false);
      }}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="text-label-md font-bold text-primary">{t("teacher.title")}</legend>
        {(["PRESENT", "ABSENT"] as const).map((value) => (
          <label key={value} className="flex items-center gap-2 text-body-sm">
            <input type="radio" name={`${ids}-status`} value={value} checked={status === value} onChange={() => setStatus(value)} />
            {t(`teacher.status.${value}`)}
          </label>
        ))}
      </fieldset>
      <p className="text-body-sm text-on-surface-variant">{t(status === "ABSENT" ? "teacher.absentEffect" : "teacher.presentEffect")}</p>
      <ReasonField id={`${ids}-reason`} label={t("reason")} value={reason} onChange={setReason} />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={primaryClass}>{t("save")}</button>
        <button type="button" onClick={() => setOpen(false)} className={secondaryClass}>{t("cancel")}</button>
      </div>
      <Status message={message} />
    </form>
  );
}

/** Correct a student's settled attendance (A9). The effect text names lessons and pay without amounts. */
export function AttendanceCorrectionForm({ sessionId, studentId, current, locale }: { sessionId: string; studentId: string; current: "ATTENDED" | "STUDENT_ABSENT"; locale: string }) {
  const { t, busy, message, run } = useAction();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const outcome = current === "ATTENDED" ? "STUDENT_ABSENT" : "ATTENDED";
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={triggerClass}>{t(`correction.open.${outcome}`)}</button>;
  return (
    <form
      className={panelClass}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run(`/api/sessions/${sessionId}/students/${studentId}/attendance-correction`, { outcome, reason }, locale, "correction.done")) setOpen(false);
      }}
    >
      <p className="text-label-md font-bold text-primary">{t(`correction.title.${outcome}`)}</p>
      <p className="text-body-sm text-on-surface-variant">{t(`correction.effect.${outcome}`)}</p>
      <ReasonField id={`${ids}-reason`} label={t("reason")} value={reason} onChange={setReason} />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={primaryClass}>{t("correction.confirm")}</button>
        <button type="button" onClick={() => setOpen(false)} className={secondaryClass}>{t("cancel")}</button>
      </div>
      <Status message={message} />
    </form>
  );
}

type TeacherOption = { id: string; displayName: string };

/**
 * Book a makeup for one student (A1–A5, A10, A11). Same teacher by default; another teacher is allowed
 * (only the makeup teacher is paid, A2). The window comes from the original session; past it, only an
 * Admin can continue with a reason. Without bookable credit, Admin or Supervisor approves with a reason.
 */
export function MakeupForm({
  sessionId,
  studentId,
  subjectId,
  sessionType,
  teacherId,
  teachers,
  durationMinutes,
  viewerTimezone,
  sessionTimezone,
  windowLastDay,
  academyTimeZone,
  isAdmin,
  locale,
}: {
  sessionId: string;
  studentId: string;
  subjectId: string;
  sessionType: "PRIVATE" | "GROUP";
  teacherId: string;
  teachers: TeacherOption[];
  durationMinutes: number;
  viewerTimezone: string;
  sessionTimezone: string;
  windowLastDay: string;
  academyTimeZone: string;
  isAdmin: boolean;
  locale: string;
}) {
  const { t, busy, message, errorCode, run } = useAction();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState({ teacherId, start: "", duration: durationMinutes, zoomJoinUrl: "", windowOverrideReason: "", packageApprovalReason: "" });
  const lastDay = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${windowLastDay}T00:00:00Z`));
  const needsOverride = errorCode === "RESCHEDULE_OVERRIDE_REASON_REQUIRED" || values.windowOverrideReason !== "";
  const needsPackageApproval = errorCode === "PACKAGE_EXPIRED_APPROVAL_REQUIRED" || values.packageApprovalReason !== "";
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={triggerClass}>{t("makeup.open")}</button>;
  return (
    <form
      className={panelClass}
      onSubmit={async (event) => {
        event.preventDefault();
        const start = wallClockInputToUtc(values.start, viewerTimezone);
        const end = new Date(start.getTime() + values.duration * 60_000);
        const ok = await run(
          `/api/sessions/${sessionId}/replacement`,
          {
            teacherId: values.teacherId,
            subjectId,
            // A makeup for one student of a group is a private session (existing per-student scope rule).
            sessionType: sessionType === "GROUP" ? "PRIVATE" : sessionType,
            scheduledStart: start.toISOString(),
            scheduledEnd: end.toISOString(),
            timezone: sessionTimezone,
            zoomJoinUrl: values.zoomJoinUrl,
            studentIds: [studentId],
            ...(values.windowOverrideReason.trim() ? { windowOverrideReason: values.windowOverrideReason.trim() } : {}),
            ...(values.packageApprovalReason.trim() ? { packageApprovalReason: values.packageApprovalReason.trim() } : {}),
          },
          locale,
          "makeup.done",
        );
        if (ok) setOpen(false);
      }}
    >
      <p className="text-label-md font-bold text-primary">{t("makeup.title")}</p>
      <p className="text-body-sm text-on-surface-variant">{t("makeup.window", { date: lastDay, timeZone: academyTimeZone })}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
          {t("makeup.teacher")}
          <select className="z-input" value={values.teacherId} onChange={(event) => setValues({ ...values, teacherId: event.target.value })}>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>{teacher.displayName}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
          {t("makeup.start", { zone: viewerTimezone })}
          <input required type="datetime-local" className="z-input" value={values.start} onChange={(event) => setValues({ ...values, start: event.target.value })} />
        </label>
        <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
          {t("makeup.duration")}
          <input required type="number" inputMode="numeric" dir="ltr" min={15} max={720} step={5} className="z-input" value={values.duration} onChange={(event) => setValues({ ...values, duration: Number(event.target.value) })} />
        </label>
        <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
          {t("makeup.zoom")}
          <input required type="url" dir="ltr" className="z-input" value={values.zoomJoinUrl} onChange={(event) => setValues({ ...values, zoomJoinUrl: event.target.value })} />
        </label>
      </div>
      {needsOverride && isAdmin ? (
        <ReasonField id={`${ids}-override`} label={t("makeup.overrideReason")} value={values.windowOverrideReason} onChange={(value) => setValues({ ...values, windowOverrideReason: value })} minLength={1} />
      ) : null}
      {needsPackageApproval ? (
        <ReasonField id={`${ids}-package`} label={t("makeup.packageApproval")} value={values.packageApprovalReason} onChange={(value) => setValues({ ...values, packageApprovalReason: value })} minLength={2} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={primaryClass}>{t("makeup.book")}</button>
        <button type="button" onClick={() => setOpen(false)} className={secondaryClass}>{t("cancel")}</button>
      </div>
      <Status message={message} />
    </form>
  );
}

/** Admin or Supervisor decides a teacher's reopening request (Q6, A8). Declining needs a reason. */
export function ReopeningDecision({ reopeningId, locale }: { reopeningId: string; locale: string }) {
  const { t, busy, message, run } = useAction();
  const ids = useId();
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const url = `/api/reports/reopen/${reopeningId}`;
  return (
    <div className="flex flex-col gap-2">
      {declining ? (
        <form
          className={panelClass}
          onSubmit={async (event) => {
            event.preventDefault();
            await run(url, { action: "REJECT", reason }, locale, "reopening.declined");
          }}
        >
          <ReasonField id={`${ids}-reason`} label={t("reopening.declineReason")} value={reason} onChange={setReason} minLength={2} />
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className={primaryClass}>{t("reopening.decline")}</button>
            <button type="button" onClick={() => setDeclining(false)} className={secondaryClass}>{t("cancel")}</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void run(url, { action: "APPROVE" }, locale, "reopening.approved")} className={primaryClass}>
            {t("reopening.approve")}
          </button>
          <button type="button" disabled={busy} onClick={() => setDeclining(true)} className={secondaryClass}>{t("reopening.decline")}</button>
        </div>
      )}
      <Status message={message} />
    </div>
  );
}

/** Admin or Supervisor reopens an approved report for correction (Q6), or closes an unused reopening. */
export function ReportReopenForm({ reportId, mode, locale }: { reportId: string; mode: "REOPEN" | "CLOSE"; locale: string }) {
  const { t, busy, message, run } = useAction();
  const ids = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className={triggerClass}>{t(`reportReopen.open.${mode}`)}</button>;
  return (
    <form
      className={panelClass}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run(`/api/reports/${reportId}/reopen`, { action: mode, reason }, locale, `reportReopen.done.${mode}`)) setOpen(false);
      }}
    >
      <p className="text-body-sm text-on-surface-variant">{t(`reportReopen.effect.${mode}`)}</p>
      <ReasonField id={`${ids}-reason`} label={t("reason")} value={reason} onChange={setReason} />
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} className={primaryClass}>{t(`reportReopen.confirm.${mode}`)}</button>
        <button type="button" onClick={() => setOpen(false)} className={secondaryClass}>{t("cancel")}</button>
      </div>
      <Status message={message} />
    </form>
  );
}

/** The teacher asks to submit an expired report (A8). */
export function ReopeningRequestForm({ sessionId, studentId, locale }: { sessionId: string; studentId: string; locale: string }) {
  const { t, busy, message, run } = useAction();
  const ids = useId();
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  if (sent) return <Status message={message} />;
  return (
    <form
      className={panelClass}
      onSubmit={async (event) => {
        event.preventDefault();
        if (await run("/api/reports/reopen", { sessionId, studentId, reason }, locale, "reopening.requested")) setSent(true);
      }}
    >
      <p className="text-label-md font-bold text-primary">{t("reopening.requestTitle")}</p>
      <p className="text-body-sm text-on-surface-variant">{t("reopening.requestHint")}</p>
      <ReasonField id={`${ids}-reason`} label={t("reason")} value={reason} onChange={setReason} />
      <button disabled={busy} className={`${primaryClass} self-start`}>{t("reopening.request")}</button>
      <Status message={message} />
    </form>
  );
}
