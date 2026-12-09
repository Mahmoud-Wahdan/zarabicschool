"use client";

import { useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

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
}: {
  sessionId: string;
  studentId: string;
  classRemarkOptions: ClassRemarkOptionLike[];
  defaultLanguage?: ReportLanguageCode;
  initial: ExistingReport | null;
  attachments: AttachmentItem[];
}) {
  const t = useTranslations("teacherReport");
  const uiLocale = useLocale();
  const [currentId, setCurrentId] = useState<string | null>(initial?.id ?? null);
  const [language, setLanguage] = useState<ReportLanguageCode | null>(initial?.language ?? defaultLanguage ?? null);
  const [form, setForm] = useState({
    attendanceOutcome: initial?.attendanceOutcome ?? "ATTENDED",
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
  const [saving, setSaving] = useState(false);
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
    if (form.classRemark === "") {
      setError(content ? content.requiredMessage : t("validationRequired"));
      return;
    }
    if (form.summary.trim().length < 2) {
      setError(content ? (form.summary.trim() ? content.tooShortMessage : content.requiredMessage) : t("validationTooShort"));
      return;
    }
    if (form.homework.trim().length < 1) {
      setError(content ? content.requiredMessage : t("validationRequired"));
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

  return (
    <form
      onSubmit={submit}
      className="z-card mt-5 flex flex-col gap-4 rounded-xl p-4 sm:p-5"
      dir={language ? reportDir(language) : undefined}
      lang={language ?? undefined}
    >
      {status === "APPROVED" || status === "ARCHIVED" ? (
        <p className="rounded-lg bg-secondary-container px-4 py-3 text-body-md text-on-secondary-container">{t("approvedReadOnly")}</p>
      ) : null}
      {status === "SUBMITTED" ? (
        <p className="rounded-lg bg-surface-container-high px-4 py-3 text-body-md text-on-surface-variant">{t("awaitingReview")}</p>
      ) : null}
      {status === "REOPENED" && initial?.status === "REOPENED" ? (
        <div className="flex flex-col gap-1 rounded-lg bg-tertiary-fixed px-4 py-3 text-on-tertiary-fixed">
          <p className="text-body-md font-bold">{t("reopenedBanner")}</p>
          {initial.reopenReason ? <p className="text-body-sm">{initial.reopenReason}</p> : null}
          {initial.reopenDeadline ? <p className="text-label-sm">{t("reopenedUntil", { date: initial.reopenDeadline })}</p> : null}
        </div>
      ) : null}
      {status === "REJECTED" && initial?.status === "REJECTED" ? (
        <div className="flex flex-col gap-1 rounded-lg bg-error-container px-4 py-3 text-on-error-container">
          <p className="text-body-md font-bold">{t("rejectedBanner")}</p>
          <p className="text-body-sm">{initial.rejectionReason}</p>
          <p className="text-label-sm text-on-surface-variant">{t("rejectedHint")}</p>
        </div>
      ) : null}

      {language ? (
        <label className="flex flex-col gap-1 text-body-sm">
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
          <span className="text-label-sm text-on-surface-variant">{t("languageHint")}</span>
        </label>
      ) : null}

      <label className="flex flex-col gap-1 text-body-sm">
        <span className="font-semibold text-on-surface">{label("attendanceLabel", "attendance")}</span>
        <select
          value={form.attendanceOutcome}
          disabled={!editable}
          onChange={(event) => setForm({ ...form, attendanceOutcome: event.target.value as ExistingReport["attendanceOutcome"] })}
          className="z-input w-full"
        >
          <option value="ATTENDED">{content ? content.attendanceAttended : t("attended")}</option>
          <option value="STUDENT_ABSENT">{content ? content.attendanceAbsent : t("absent")}</option>
        </select>
        <span className="text-label-sm text-on-surface-variant">{content ? content.frozenHint : t("frozenHint")}</span>
      </label>

      <label className="flex flex-col gap-1 text-body-sm">
        <span className="font-semibold text-on-surface">{label("classRemarkLabel", "classRemark")}</span>
        <select
          value={form.classRemark}
          disabled={!editable}
          aria-required="true"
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
      </label>

      <label className="flex flex-col gap-1 text-body-sm">
        <span className="font-semibold text-on-surface">{label("summaryLabel", "summary")}</span>
        <textarea
          aria-required="true"
          maxLength={5000}
          disabled={!editable}
          value={form.summary}
          onChange={(event) => setForm({ ...form, summary: event.target.value })}
          placeholder={content ? content.summaryPlaceholder : undefined}
          className="z-textarea min-h-28 w-full"
        />
      </label>

      <label className="flex flex-col gap-1 text-body-sm">
        <span className="font-semibold text-on-surface">{label("homeworkLabel", "homework")}</span>
        <textarea
          aria-required="true"
          maxLength={5000}
          disabled={!editable}
          value={form.homework}
          onChange={(event) => setForm({ ...form, homework: event.target.value })}
          placeholder={content ? content.homeworkPlaceholder : undefined}
          className="z-textarea min-h-24 w-full"
        />
        <span className="text-label-sm text-on-surface-variant">{content ? content.homeworkHint : t("homeworkHint")}</span>
      </label>

      <label className="flex flex-col gap-1 text-body-sm">
        <span className="font-semibold text-on-surface">
          {label("notesLabel", "notes")}{" "}
          <span className="font-normal text-on-surface-variant">({content ? content.optionalLabel : t("optional")})</span>
        </span>
        <textarea
          maxLength={5000}
          disabled={!editable}
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
          placeholder={content ? content.notesPlaceholder : undefined}
          className="z-textarea min-h-20 w-full"
        />
      </label>

      <fieldset disabled={!editable} aria-describedby="session-issues-hint" className="flex flex-col gap-2 text-body-sm">
        <legend className="mb-1 font-semibold text-on-surface">
          {label("sessionIssuesLabel", "operationalEvents")}{" "}
          <span className="font-normal text-on-surface-variant">({content ? content.optionalLabel : t("optional")})</span>
        </legend>
        <p id="session-issues-hint" className="text-label-sm text-on-surface-variant">
          {label("sessionIssuesHint", "operationalEventsHint")}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {SESSION_ISSUE_IDS.map((id) => (
            <label
              key={id}
              className="flex min-h-11 items-center gap-3 rounded-lg border border-outline-variant px-3 py-2 has-[:checked]:border-primary"
            >
              <input
                type="checkbox"
                checked={sessionIssues.issues.includes(id)}
                onChange={() => toggleIssue(id)}
                className="h-4 w-4 shrink-0 accent-secondary"
              />
              <span className="text-on-surface">{issuePack.sessionIssueOptions[id]}</span>
            </label>
          ))}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-on-surface">
            {issuePack.sessionIssuesDetailsLabel}{" "}
            <span className="text-on-surface-variant">({content ? content.optionalLabel : t("optional")})</span>
          </span>
          <textarea
            maxLength={SESSION_ISSUE_DETAILS_MAX}
            value={sessionIssues.details}
            onChange={(event) => setSessionIssues({ ...sessionIssues, details: event.target.value })}
            className="z-textarea min-h-16 w-full"
          />
        </label>
        {legacyIssues.length ? (
          <div className="rounded-lg bg-surface-container px-3 py-2">
            <p className="text-label-sm font-semibold text-on-surface-variant">{issuePack.sessionIssuesLegacyLabel}</p>
            <ul dir="ltr" className="mt-1 flex flex-col gap-0.5 text-label-sm text-on-surface">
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

      {currentId ? (
        <ReportAttachments
          key={`${currentId}:${uploaded.length}`}
          reportId={currentId}
          initial={uploaded}
          editable={editable || attachmentRetry}
          title={content ? content.attachmentsLabel : undefined}
        />
      ) : (
        <label className="flex flex-col gap-1 text-body-sm">
          <span className="font-semibold text-on-surface">
            {content ? content.attachmentsLabel : t("attachments.title")}{" "}
            <span className="font-normal text-on-surface-variant">({content ? content.optionalLabel : t("optional")})</span>
          </span>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={[...ALLOWED_UPLOAD_TYPES, "audio/*"].join(",")}
            disabled={saving}
            onChange={(event) => pickFiles(event.target.files)}
            className="w-full rounded-lg border border-outline-variant px-3 py-2 text-body-sm"
          />
          <span className="text-label-sm text-on-surface-variant">{t("attachments.uploadHint")}</span>
          {pendingFiles.length > 0 ? (
            <span className="text-label-sm text-on-surface-variant">{t("pendingFiles", { count: pendingFiles.length })}</span>
          ) : null}
        </label>
      )}

      {error ? (
        <p role="alert" className="rounded-lg bg-error-container px-3.5 py-2.5 text-body-sm text-on-error-container">
          {error}
        </p>
      ) : null}
      {message ? (
        <p role="status" className="rounded-lg bg-secondary-container px-3.5 py-2.5 text-body-sm text-on-secondary-container">
          {message}
        </p>
      ) : null}

      {editable ? (
        <button type="submit" disabled={saving} className="btn btn-primary self-start">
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
      ) : null}
    </form>
  );
}
