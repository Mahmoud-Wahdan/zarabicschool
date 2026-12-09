import { z } from "zod";

/**
 * Session Issues (owner, 2026-12-09): what went wrong during a session, recorded by the teacher in the
 * report. Stored in the existing `reports.operational_events` JSON column (no migration) as
 * `{ issues: [stable ids], details }`. Older reports carry free-form keys from the former raw-JSON input;
 * they are kept as `legacy` — shown, preserved on edit, never rewritten.
 *
 * Evidence for administrative review only. Never read for attendance, student credits, teacher payroll,
 * compensation or any money calculation. Client-safe (used by the report form).
 */
export const SESSION_ISSUE_IDS = [
  "STUDENT_LATE",
  "TEACHER_LATE",
  "STUDENT_CONNECTION",
  "TEACHER_CONNECTION",
  "AUDIO_VIDEO",
  "SESSION_LINK",
  "OTHER",
] as const;
export type SessionIssueId = (typeof SESSION_ISSUE_IDS)[number];
export const SESSION_ISSUE_DETAILS_MAX = 1000;

export type SessionIssues = { issues: SessionIssueId[]; details: string; legacy: Record<string, unknown> };

const isIssueId = (value: unknown): value is SessionIssueId =>
  typeof value === "string" && (SESSION_ISSUE_IDS as readonly string[]).includes(value);

/** Canonical order, no duplicates, known ids only. */
function canonical(ids: readonly unknown[]): SessionIssueId[] {
  return SESSION_ISSUE_IDS.filter((id) => ids.includes(id));
}

/** Stored JSON → form/display model. Tolerant of anything an older report may hold. */
export function readSessionIssues(value: unknown): SessionIssues {
  if (value === null || value === undefined) return { issues: [], details: "", legacy: {} };
  if (typeof value !== "object" || Array.isArray(value)) return { issues: [], details: "", legacy: { value } };
  const { issues, details, ...rest } = value as Record<string, unknown>;
  const legacy: Record<string, unknown> = { ...rest };
  if (issues !== undefined && !Array.isArray(issues)) legacy.issues = issues;
  if (details !== undefined && typeof details !== "string") legacy.details = details;
  return {
    issues: Array.isArray(issues) ? canonical(issues) : [],
    details: typeof details === "string" ? details : "",
    legacy,
  };
}

/** Form/display model → stored JSON; null when there is nothing to keep. */
export function toStoredSessionIssues(input: SessionIssues): Record<string, unknown> | null {
  const issues = canonical(input.issues);
  const details = input.details.trim();
  const stored: Record<string, unknown> = { ...input.legacy };
  if (issues.length) stored.issues = issues;
  if (details) stored.details = details;
  return Object.keys(stored).length ? stored : null;
}

/**
 * What the report API writes: undefined = field absent (older clients; keep the stored value),
 * null = nothing left (clear it), otherwise the normalized object.
 */
export function sessionIssuesWriteValue(input: Record<string, unknown> | undefined): Record<string, unknown> | null | undefined {
  return input === undefined ? undefined : toStoredSessionIssues(readSessionIssues(input));
}

/** API input: the structured keys are validated; preserved legacy keys pass through untouched. */
export const sessionIssuesSchema = z.record(z.string(), z.unknown()).superRefine((value, ctx) => {
  if ("issues" in value && !(Array.isArray(value.issues) && value.issues.every(isIssueId))) {
    ctx.addIssue({ code: "custom", path: ["issues"], message: "Unknown session issue." });
  }
  if ("details" in value && !(typeof value.details === "string" && value.details.trim().length <= SESSION_ISSUE_DETAILS_MAX)) {
    ctx.addIssue({ code: "custom", path: ["details"], message: "Session issue details are too long." });
  }
});
