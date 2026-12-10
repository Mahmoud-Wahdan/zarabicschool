"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { Link } from "../../../../../../i18n/navigation";
import Icon from "../../../../../_components/ui/icon";

import {
  classRemarkLabel,
  REPORT_LANGUAGE_OPTIONS,
  reportDir,
  SESSION_REPORT_CONTENT,
  type ClassRemarkOptionLike,
  type ReportLanguageCode,
  type SessionReportContent,
} from "../../../../../../lib/reports/report-language";
import {
  readSessionIssues,
  SESSION_ISSUE_DETAILS_MAX,
  SESSION_ISSUE_IDS,
  toStoredSessionIssues,
  type SessionIssueId,
} from "../../../../../../lib/reports/session-issues";
import ReportAttachments, { type AttachmentItem } from "./report-attachments";

/** Client-side pre-check only — the server re-validates by content signature and size. */
const ALLOWED_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const isAllowedUpload = (file: File) => ALLOWED_UPLOAD_TYPES.includes(file.type) || file.type.startsWith("audio/");
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_UPLOAD_FILES = 10;
type TextKey = { [K in keyof SessionReportContent]: SessionReportContent[K] extends string ? K : never }[keyof SessionReportContent];
const FIELD_ERROR_KEYS = ["classRemark", "summary", "homework", "notes", "operationalEvents", "language"] as const;
const KNOWN_ERROR_CODES = new Set([
  "SESSION_NOT_FINISHED",
  "SESSION_NOT_REPORTABLE",
  "REPORT_WINDOW_CLOSED",
  "ALREADY_SUBMITTED",
  "REPORT_IMMUTABLE",
  "REOPEN_EXPIRED",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "ATTACHMENT_TOO_LARGE",
  "INVALID_ATTACHMENT_TYPE",
  "STORAGE_NOT_CONFIGURED",
  "ATTACHMENTS_MIGRATION_PENDING",
  "STORAGE_ERROR",
  "STORAGE_MIGRATION_PENDING",
  "UPLOAD_FAILED",
]);

export type ExistingReport = {
  id: string;
  status: "SUBMITTED" | "REJECTED" | "APPROVED" | "ARCHIVED" | "REOPENED";
  attendanceOutcome: "ATTENDED" | "STUDENT_ABSENT";
  classRemark: string;
  summary: string;
  homework: string;
  notes: string;
  /** Stored Session Issues JSON as-is (structured, legacy free-form, or null). */
  operationalEvents: unknown;
  rejectionReason: string | null;
  /** Batch 5 B5-07: why staff reopened an approved report, and until when it can be corrected. */
  reopenReason?: string | null;
  reopenDeadline?: string | null;
  language?: ReportLanguageCode;
};

/**
 * Per-student session report (mobile-first, RTL-first). Editing is allowed only
 * while the report is missing or REJECTED; SUBMITTED shows a waiting state and
 * APPROVED/ARCHIVED are read-only. The attendance outcome and the claimed extra
 * time are frozen from the first submission (owner decision 2026-10-14).
 *
 * Session 1 (owner, 2026-10-18 — CONTEXT §9): the teacher writes the report in
 * the STUDENT'S language (default = the student's report_language; changeable
 * per report). When a language is active, the form's labels, dropdown options,
 * placeholders and validation messages render in that language with its dir —
 * regardless of the site UI locale. `language === null` (before the Session 1
 * migration lands) keeps the previous UI-locale behavior unchanged.
 */
export default function ReportForm({
  sessionId,
  studentId,
  classRemarkOptions,
  defaultLanguage,
  initial,
  attachments,
  next = null,
}: {
  sessionId: string;
  studentId: string;
  classRemarkOptions: ClassRemarkOptionLike[];
  defaultLanguage?: ReportLanguageCode;
  initial: ExistingReport | null;
  attachments: AttachmentItem[];
  /** The next report this teacher still owes, offered after a successful submit (teacher audit T-062). */
  next?: { href: string; name: string } | null;
}) {
  const t = useTranslations("teacherReport");
  const uiLocale = useLocale();
  const [currentId, setCurrentId] = useState<string | null>(initial?.id ?? null);
  const [language, setLanguage] = useState<ReportLanguageCode | null>(initial?.language ?? defaultLanguage ?? null);
  const [form, setForm] = useState<{
    attendanceOutcome: ExistingReport["attendanceOutcome"] | null;
    classRemark: string;
    summary: string;
    homework: string;
    notes: string;
  }>({
    // No preset answer on a new report (owner, 2026-12-10): the teacher chooses. A stored answer
    // stays fixed from the first submission (owner decision 2026-10-14).
    attendanceOutcome: initial?.attendanceOutcome ?? null,
    // A stored slug that is no longer in the academy's list starts EMPTY: a controlled
    // <select> whose value matches no option would DISPLAY the first enabled option while
    // the state keeps the stale slug (the server then rejects it). Empty = the disabled
    // placeholder shows, and the teacher must pick a real option.
    classRemark:
      initial?.classRemark && classRemarkOptions.some((option) => option.slug === initial.classRemark)
        ? initial.classRemark
        : "",
    summary: initial?.summary ?? "",
    homework: initial?.homework ?? "",
    notes: initial?.notes ?? "",
  });
  // Session Issues: stable ids + optional details; an older report's free-form keys ride along unchanged.
  const [sessionIssues, setSessionIssues] = useState(() => readSessionIssues(initial?.operationalEvents));
  const [status, setStatus] = useState(initial?.status ?? null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Field-level errors (teacher audit T-053): shown on the field, which is marked invalid and focused.
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<"attendance" | "classRemark" | "summary" | "homework", string>>>({});
  const [saving, setSaving] = useState(false);
  const [pickedNames, setPickedNames] = useState<string[]>([]);
  const [uploaded, setUploaded] = useState<AttachmentItem[]>(attachments);
  // Files picked before the FIRST submission (the report row does not exist yet);
  // they upload to the new report right after the submit succeeds.
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [attachmentRetry, setAttachmentRetry] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Editable only while missing, REJECTED or REOPENED by staff (the server enforces the same rule).
  const editable = status === null || status === "REJECTED" || status === "REOPENED";
  // Remark labels: the report language when active, else the UI locale (never the raw slug).
  const remarkLanguage: ReportLanguageCode = language ?? (uiLocale === "en" ? "en" : "ar");

  /**
   * Localized message for a coded API error; falls back to the generic message. A
   * VALIDATION_ERROR names the failing field when the server reports one, so a
   * non-field cause (e.g. an identifier) is never shown as "fill the fields".
   */
  function errorMessage(code: unknown, fields?: unknown): string {
    if (code === "VALIDATION_ERROR" && fields && typeof fields === "object") {
      const field = FIELD_ERROR_KEYS.find((key) => key in fields);
      if (field) return t(`errors.fields.${field}`);
    }
    return typeof code === "string" && KNOWN_ERROR_CODES.has(code) ? t(`errors.${code}`) : t("errorGeneric");
  }

  function pickFiles(list: FileList | null) {
    setError("");
    const picked = Array.from(list ?? []);
    const rejected = picked.find((file) => !isAllowedUpload(file) || file.size > MAX_UPLOAD_BYTES);
    if (rejected) {
      setError(t(rejected.size > MAX_UPLOAD_BYTES ? "errors.ATTACHMENT_TOO_LARGE" : "errors.INVALID_ATTACHMENT_TYPE"));
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setPendingFiles(picked.slice(0, MAX_UPLOAD_FILES));
    setPickedNames(picked.slice(0, MAX_UPLOAD_FILES).map((file) => file.name));
  }

  // Report-language content pack (null = pre-migration fallback to UI-locale labels).
  const content = language ? SESSION_REPORT_CONTENT[language] : null;
  const label = (packKey: TextKey, uiKey: string) =>
    content ? content[packKey] : t(uiKey);
  // Issue option labels always come from a pack: the report language, else the UI locale.
  const issuePack = content ?? SESSION_REPORT_CONTENT[uiLocale === "en" ? "en" : "ar"];
  const legacyIssues = Object.entries(sessionIssues.legacy);

  function toggleIssue(id: SessionIssueId) {
    setSessionIssues((current) => ({
      ...current,
      issues: current.issues.includes(id) ? current.issues.filter((issue) => issue !== id) : [...current.issues, id],
    }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    // Validation messages render in the report language when one is active
    // (CONTEXT §9); otherwise the UI-locale server error shape applies.
    const required = content ? content.requiredMessage : t("validationRequired");
    const problems: typeof fieldErrors = {};
    if (form.attendanceOutcome === null) problems.attendance = t("attendanceRequired");
    if (form.classRemark === "") problems.classRemark = required;
    if (form.summary.trim().length < 2) problems.summary = content ? (form.summary.trim() ? content.tooShortMessage : content.requiredMessage) : t("validationTooShort");
    if (form.homework.trim().length < 1) problems.homework = required;
    setFieldErrors(problems);
    const firstProblem = (["attendance", "classRemark", "summary", "homework"] as const).find((key) => problems[key]);
    if (firstProblem) {
      document.getElementById(`report-${firstProblem}`)?.focus();
      return;
    }
    // Always sent: an empty object tells the server to clear issues the teacher unchecked.
    const operationalEvents = toStoredSessionIssues(sessionIssues) ?? {};
    setSaving(true);
    let response: Response;
    try {
      response = await fetch(`/api/sessions/${sessionId}/students/${studentId}/report`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, operationalEvents, language: language ?? undefined }),
      });
    } catch {
      // Network failure: nothing was accepted and no file was uploaded; picked files stay for the retry.
      setSaving(false);
      setError(t("errorGeneric"));
      return;
    }
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      // Rejected submit: no file is uploaded (uploads happen only after acceptance).
      setSaving(false);
      setError(errorMessage(payload?.error?.code, payload?.error?.fields));
      return;
    }
    const reportId: string | null = payload?.data?.id ?? currentId;
    setStatus("SUBMITTED");
    if (reportId) setCurrentId(reportId);
    if (reportId && pendingFiles.length > 0) {
      // The report is already accepted; an attachment failure never undoes it.
      const upload = new FormData();
      pendingFiles.forEach((file) => upload.append("files", file));
      // The server request is atomic (a failure removes every object and row it created),
      // so a failed request leaves nothing behind. Either way the list is re-read from the
      // server, so a retry starts from what actually landed and never duplicates a file.
      const uploadResponse = await fetch(`/api/reports/${reportId}/attachments`, { method: "POST", body: upload }).catch(() => null);
      const uploadPayload = uploadResponse ? await uploadResponse.json().catch(() => null) : null;
      if (!uploadResponse?.ok) {
        setAttachmentRetry(true);
        setError(`${t("attachmentsAfterSubmitFailed")} ${errorMessage(uploadPayload?.error?.code)}`);
      }
      const listResponse = await fetch(`/api/reports/${reportId}/attachments`).catch(() => null);
      const listPayload = listResponse?.ok ? await listResponse.json().catch(() => null) : null;
      if (listPayload?.data) setUploaded(listPayload.data);
      setPendingFiles([]);
    }
    setSaving(false);
    setMessage(t("submittedMessage"));
  }

  const uiDir = uiLocale === "ar" ? "rtl" : "ltr";
  const invalid = (key: keyof typeof fieldErrors) => (fieldErrors[key] ? { "aria-invalid": true as const, "aria-describedby": `report-${key}-error` } : {});
  const fieldError = (key: keyof typeof fieldErrors) =>
    fieldErrors[key] ? (
      <p id={`report-${key}-error`} className="flex items-center gap-1 text-body-sm font-semibold text-error">
        <Icon name="error" size={16} />
        {fieldErrors[key]}
      </p>
    ) : null;
  const optional = <span className="font-normal text-on-surface-variant">({content ? content.optionalLabel : t("optional")})</span>;
  const attendanceText = (value: ExistingReport["attendanceOutcome"]) =>
    value === "ATTENDED" ? (content ? content.attendanceAttended : t("attended")) : content ? content.attendanceAbsent : t("absent");

  return (
    <form
      onSubmit={submit}
      noValidate
      className="z-card mt-2 flex flex-col gap-5 rounded-xl p-4 sm:p-6"
      dir={language ? reportDir(language) : undefined}
      lang={language ?? undefined}
    >
      {/* Status banners speak the interface language, so they keep its direction (teacher audit T-055). */}
      {status === "APPROVED" || status === "ARCHIVED" ? (
        <p dir={uiDir} lang={uiLocale} className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-surface px-4 py-3 text-body-md text-on-surface">
          <Icon name="verified" size={18} className="text-success" />
          {t("approvedReadOnly")}
        </p>
      ) : null}
      {status === "SUBMITTED" && !message ? (
        <p dir={uiDir} lang={uiLocale} className="flex items-center gap-2 rounded-lg bg-surface-container-high px-4 py-3 text-body-md text-on-surface-variant">
          <Icon name="hourglass_top" size={18} />
          {t("awaitingReview")}
        </p>
      ) : null}
      {status === "REOPENED" && initial?.status === "REOPENED" ? (
        <div dir={uiDir} lang={uiLocale} className="flex flex-col gap-1 rounded-lg bg-tertiary-fixed px-4 py-3 text-on-tertiary-fixed">
          <p className="text-body-md font-bold">{t("reopenedBanner")}</p>
          {initial.reopenReason ? <p className="text-body-sm"><bdi>{initial.reopenReason}</bdi></p> : null}
          {initial.reopenDeadline ? <p className="text-label-md">{t("reopenedUntil", { date: initial.reopenDeadline })}</p> : null}
        </div>
      ) : null}
      {status === "REJECTED" && initial?.status === "REJECTED" ? (
        <div dir={uiDir} lang={uiLocale} className="flex flex-col gap-1 rounded-lg bg-error-container px-4 py-3 text-on-error-container">
          <p className="text-body-md font-bold">{t("rejectedBanner")}</p>
          <p className="text-body-md"><bdi>{initial.rejectionReason}</bdi></p>
          <p className="text-body-sm">{t("rejectedHint")}</p>
        </div>
      ) : null}

      {language ? (
        <label className="flex flex-col gap-1 text-body-sm sm:max-w-xs">
          <span className="font-semibold text-on-surface">{label("languageLabel", "languageLabel")}</span>
          <select
            value={language}
            disabled={!editable}
            onChange={(event) => setLanguage(event.target.value as ReportLanguageCode)}
            className="z-input w-full"
          >
            {REPORT_LANGUAGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.nativeName}
              </option>
            ))}
          </select>
          <span className="text-body-sm text-on-surface-variant">{t("languageHint")}</span>
        </label>
      ) : null}

      {initial ? (
        <div className="flex flex-col gap-1 text-body-sm">
          <span className="font-semibold text-on-surface">{label("attendanceLabel", "attendance")}</span>
          <p className="flex min-h-11 items-center gap-2 rounded-lg bg-surface-container-low px-3 text-body-md text-on-surface">
            <Icon name="lock" size={16} className="text-on-surface-variant" />
            <span>{attendanceText(initial.attendanceOutcome)}</span>
          </p>
          <span className="text-body-sm text-on-surface-variant">{t("lockedAttendance")}</span>
        </div>
      ) : (
        <div className="flex flex-col gap-2 text-body-sm">
          <span id="report-attendance-label" className="font-semibold text-on-surface">{label("attendanceLabel", "attendance")}</span>
          <div
            id="report-attendance"
            role="radiogroup"
            aria-labelledby="report-attendance-label"
            aria-required="true"
            tabIndex={-1}
            {...invalid("attendance")}
            className="grid grid-cols-2 gap-2 outline-none"
          >
            {(["ATTENDED", "STUDENT_ABSENT"] as const).map((value) => (
              <label
                key={value}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 px-3 text-body-md font-semibold transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--emerald)] ${
                  form.attendanceOutcome === value
                    ? value === "ATTENDED"
                      ? "border-secondary bg-secondary/10 text-on-surface"
                      : "border-error bg-error-container/50 text-on-surface"
                    : fieldErrors.attendance
                      ? "border-error/60 text-on-surface"
                      : "border-outline-variant text-on-surface hover:bg-surface-container-low"
                }`}
              >
                <input
                  type="radio"
                  name="attendanceOutcome"
                  value={value}
                  checked={form.attendanceOutcome === value}
                  disabled={!editable}
                  onChange={() => {
                    setForm({ ...form, attendanceOutcome: value });
                    setFieldErrors({ ...fieldErrors, attendance: undefined });
                  }}
                  className="sr-only"
                />
                <Icon name={value === "ATTENDED" ? "check_circle" : "person_off"} size={20} />
                {attendanceText(value)}
              </label>
            ))}
          </div>
          {fieldError("attendance")}
          <span className="flex items-center gap-1 text-body-sm text-on-surface-variant">
            <Icon name="lock" size={14} />
            {content ? content.frozenHint : t("frozenHint")}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-1 text-body-sm">
        <label htmlFor="report-summary" className="font-semibold text-on-surface">{label("summaryLabel", "summary")}</label>
        <textarea
          id="report-summary"
          aria-required="true"
          {...invalid("summary")}
          maxLength={5000}
          disabled={!editable}
          value={form.summary}
          onChange={(event) => setForm({ ...form, summary: event.target.value })}
          placeholder={content ? content.summaryPlaceholder : undefined}
          className="z-textarea min-h-28 w-full resize-y"
        />
        {fieldError("summary")}
      </div>

      <div className="flex flex-col gap-1 text-body-sm">
        <label htmlFor="report-homework" className="font-semibold text-on-surface">{label("homeworkLabel", "homework")}</label>
        <textarea
          id="report-homework"
          aria-required="true"
          {...invalid("homework")}
          maxLength={5000}
          disabled={!editable}
          value={form.homework}
          onChange={(event) => setForm({ ...form, homework: event.target.value })}
          placeholder={content ? content.homeworkPlaceholder : undefined}
          className="z-textarea min-h-20 w-full resize-y"
        />
        {fieldError("homework")}
        <span className="text-body-sm text-on-surface-variant">{content ? content.homeworkHint : t("homeworkHint")}</span>
      </div>

      <div className="flex flex-col gap-1 text-body-sm sm:max-w-md">
        <label htmlFor="report-classRemark" className="font-semibold text-on-surface">{label("classRemarkLabel", "classRemark")}</label>
        <select
          id="report-classRemark"
          value={form.classRemark}
          disabled={!editable}
          aria-required="true"
          {...invalid("classRemark")}
          onChange={(event) => setForm({ ...form, classRemark: event.target.value })}
          className="z-input w-full"
        >
          <option value="" disabled>
            — {content ? content.classRemarkLabel : t("classRemark")} —
          </option>
          {classRemarkOptions.map((option) => (
            <option key={option.slug} value={option.slug}>
              {classRemarkLabel(classRemarkOptions, option.slug, remarkLanguage)}
            </option>
          ))}
        </select>
        {fieldError("classRemark")}
      </div>

      <div className="flex flex-col gap-1 text-body-sm">
        <label htmlFor="report-notes" className="font-semibold text-on-surface">
          {label("notesLabel", "notes")} {optional}
        </label>
        <textarea
          id="report-notes"
          maxLength={5000}
          disabled={!editable}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
          placeholder={content ? content.notesPlaceholder : undefined}
          className="z-textarea min-h-16 w-full resize-y"
        />
      </div>

      <details
        className="group rounded-xl border border-outline-variant"
        open={sessionIssues.issues.length > 0 || Boolean(sessionIssues.details) || legacyIssues.length > 0}
      >
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 text-body-md font-semibold text-on-surface">
          <span className="flex items-center gap-2">
            <Icon name="report_problem" size={18} className="text-on-surface-variant" />
            <span dir={uiDir} lang={uiLocale}>{t("issuesToggle")}</span>
            {sessionIssues.issues.length ? <span className="badge badge--pending tabular-nums">{sessionIssues.issues.length}</span> : null}
          </span>
          <Icon name="expand_more" size={20} className="transition-transform group-open:rotate-180" />
        </summary>
        <fieldset disabled={!editable} aria-describedby="session-issues-hint" className="flex flex-col gap-2 border-t border-outline-variant px-4 py-3 text-body-sm">
          <legend className="sr-only">{label("sessionIssuesLabel", "operationalEvents")}</legend>
          <p id="session-issues-hint" className="text-body-sm text-on-surface-variant">
            {label("sessionIssuesHint", "operationalEventsHint")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {SESSION_ISSUE_IDS.map((id) => (
              <label
                key={id}
                className="flex min-h-11 items-center gap-3 rounded-lg border border-outline-variant px-3 py-2 has-[:checked]:border-secondary has-[:checked]:bg-secondary/5"
              >
                <input
                  type="checkbox"
                  checked={sessionIssues.issues.includes(id)}
                  onChange={() => toggleIssue(id)}
                  className="h-5 w-5 shrink-0 accent-secondary"
                />
                <span className="text-on-surface">{issuePack.sessionIssueOptions[id]}</span>
              </label>
            ))}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-on-surface">
              {issuePack.sessionIssuesDetailsLabel} {optional}
            </span>
            <textarea
              maxLength={SESSION_ISSUE_DETAILS_MAX}
              value={sessionIssues.details}
              onChange={(event) => setSessionIssues({ ...sessionIssues, details: event.target.value })}
              className="z-textarea min-h-16 w-full resize-y"
            />
          </label>
          {legacyIssues.length ? (
            <div className="rounded-lg bg-surface-container px-3 py-2">
              <p className="text-label-md font-semibold text-on-surface-variant">{issuePack.sessionIssuesLegacyLabel}</p>
              <ul dir="ltr" className="mt-1 flex flex-col gap-0.5 text-label-md text-on-surface">
                {legacyIssues.map(([key, value]) => (
                  <li key={key}>
                    <span className="font-semibold">{key}</span>
                    {value !== null && value !== undefined && value !== "" ? `: ${typeof value === "object" ? JSON.stringify(value) : String(value)}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </fieldset>
      </details>

      {currentId ? (
        <ReportAttachments
          key={`${currentId}:${uploaded.length}`}
          reportId={currentId}
          initial={uploaded}
          editable={editable || attachmentRetry}
          title={content ? content.attachmentsLabel : undefined}
        />
      ) : (
        <div className="flex flex-col gap-1 text-body-sm">
          <span className="font-semibold text-on-surface">
            {content ? content.attachmentsLabel : t("attachments.title")} {optional}
          </span>
          {/* A localized button instead of the browser's own file control (teacher audit T-057). */}
          <label dir={uiDir} lang={uiLocale} className="flex flex-wrap items-center gap-3">
            <span className="btn btn-outline min-h-11 cursor-pointer px-4 has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
              <Icon name="folder_open" size={18} />
              {t("chooseFiles")}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={[...ALLOWED_UPLOAD_TYPES, "audio/*"].join(",")}
                disabled={saving}
                onChange={(event) => pickFiles(event.target.files)}
                className="sr-only"
              />
            </span>
            <span className="min-w-0 truncate text-body-sm text-on-surface-variant">
              {pickedNames.length ? pickedNames.join("، ") : t("noFilesChosen")}
            </span>
          </label>
          <span dir={uiDir} lang={uiLocale} className="text-body-sm text-on-surface-variant">{t("attachments.uploadHint")}</span>
        </div>
      )}

      {error ? (
        <p role="alert" dir={uiDir} lang={uiLocale} className="rounded-lg bg-error-container px-3.5 py-2.5 text-body-sm text-on-error-container">
          {error}
        </p>
      ) : null}
      {message ? (
        <div role="status" dir={uiDir} lang={uiLocale} className="flex flex-col gap-3 rounded-lg bg-success-surface px-4 py-3 text-body-md text-on-surface">
          <p className="flex items-center gap-2 font-semibold">
            <Icon name="check_circle" size={18} className="text-success" />
            {message}
          </p>
          <div className="flex flex-wrap gap-2">
            {next ? (
              <Link href={next.href} className="btn btn-primary min-h-11 px-4">
                <Icon name="edit_note" size={18} />
                {t("nextReport", { name: next.name })}
              </Link>
            ) : null}
            <Link href="/teacher" className="btn btn-outline min-h-11 px-4">
              <Icon name="home" size={18} />
              {t("backToToday")}
            </Link>
          </div>
        </div>
      ) : null}

      {editable ? (
        <div className="sticky bottom-20 z-10 -mx-4 -mb-4 border-t border-outline-variant bg-surface-container-lowest/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 lg:bottom-0">
          <button type="submit" disabled={saving} className="btn btn-primary min-h-12 w-full text-body-md sm:w-auto sm:px-8">
            {saving
              ? content
                ? content.submittingLabel
                : t("submitting")
              : initial?.status === "REJECTED" || initial?.status === "REOPENED"
                ? content
                  ? content.resubmitLabel
                  : t("resubmit")
                : content
                  ? content.submitLabel
                  : t("submit")}
          </button>
        </div>
      ) : null}
    </form>
  );
}
