import type { ZodIssue } from "zod";

type ApplicationIssue = Pick<ZodIssue, "code" | "path" | "message">;

export function applicationErrorMessage(
  code: unknown,
  validationMessage: string,
  invalidAudioTypeMessage: string,
): string {
  return code === "INVALID_AUDIO_TYPE" ? invalidAudioTypeMessage : validationMessage;
}

function issuePath(path: PropertyKey[]): string {
  return path.map(String).join(".");
}

export function applicationFieldErrors(
  issues: readonly ApplicationIssue[],
): Record<string, string[]> {
  const fieldErrors: Record<string, string[]> = {};

  for (const issue of issues) {
    const path = issuePath(issue.path);
    if (!path) continue;
    (fieldErrors[path] ??= []).push(issue.message);
  }

  return fieldErrors;
}

export function applicationValidationDiagnostics(
  issues: readonly ApplicationIssue[],
): { path: string; code: string }[] {
  return issues.map((issue) => ({
    path: issuePath(issue.path),
    code: issue.code,
  }));
}

export function localizeApplicationFieldErrors(
  fieldErrors: Record<string, string[]>,
  localizedMessage: string,
): Record<string, string[]> {
  return Object.fromEntries(
    Object.keys(fieldErrors).map((path) => [path, [localizedMessage]]),
  );
}
