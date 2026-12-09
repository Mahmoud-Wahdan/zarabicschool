/**
 * Session Issues (owner, 2026-12-09): the report's optional evidence field, stored in the existing
 * `reports.operational_events` JSON column as `{ issues: [stable ids], details }`. Older reports keep their
 * free-form keys, which are shown and preserved but never edited. Evidence for review only — nothing
 * here feeds attendance, credits, payroll or money.
 */
import {
  readSessionIssues,
  SESSION_ISSUE_DETAILS_MAX,
  SESSION_ISSUE_IDS,
  sessionIssuesSchema,
  sessionIssuesWriteValue,
  toStoredSessionIssues,
} from "../lib/reports/session-issues";

test("the stable identifiers are fixed", () => {
  expect(SESSION_ISSUE_IDS).toEqual([
    "STUDENT_LATE",
    "TEACHER_LATE",
    "STUDENT_CONNECTION",
    "TEACHER_CONNECTION",
    "AUDIO_VIDEO",
    "SESSION_LINK",
    "OTHER",
  ]);
});

describe("readSessionIssues", () => {
  test("nothing stored means no issues", () => {
    expect(readSessionIssues(null)).toEqual({ issues: [], details: "", legacy: {} });
    expect(readSessionIssues(undefined)).toEqual({ issues: [], details: "", legacy: {} });
  });

  test("reads the structured shape, in the canonical order, without duplicates or unknown ids", () => {
    expect(readSessionIssues({ issues: ["OTHER", "STUDENT_LATE", "STUDENT_LATE", "NOPE"], details: "Mic broke" }))
      .toEqual({ issues: ["STUDENT_LATE", "OTHER"], details: "Mic broke", legacy: {} });
  });

  test("keeps the free-form keys of older reports as legacy", () => {
    expect(readSessionIssues({ late_entry_minutes: 5, note: "wifi" }))
      .toEqual({ issues: [], details: "", legacy: { late_entry_minutes: 5, note: "wifi" } });
  });

  test("a non-array issues key or non-string details from an old report stays legacy", () => {
    expect(readSessionIssues({ issues: "late", details: 3 }))
      .toEqual({ issues: [], details: "", legacy: { issues: "late", details: 3 } });
  });

  test("anything that is not a JSON object is treated as legacy", () => {
    expect(readSessionIssues(["x"])).toEqual({ issues: [], details: "", legacy: { value: ["x"] } });
    expect(readSessionIssues("late")).toEqual({ issues: [], details: "", legacy: { value: "late" } });
  });
});

describe("toStoredSessionIssues", () => {
  test("nothing selected and nothing legacy is stored as null", () => {
    expect(toStoredSessionIssues({ issues: [], details: "  ", legacy: {} })).toBeNull();
  });

  test("stores ids and trimmed details, omitting empty parts", () => {
    expect(toStoredSessionIssues({ issues: ["AUDIO_VIDEO"], details: "  ", legacy: {} })).toEqual({ issues: ["AUDIO_VIDEO"] });
    expect(toStoredSessionIssues({ issues: [], details: " Link expired ", legacy: {} })).toEqual({ details: "Link expired" });
  });

  test("legacy keys of an older report are preserved alongside new selections", () => {
    expect(toStoredSessionIssues({ issues: ["TEACHER_LATE"], details: "", legacy: { late_entry_minutes: 5 } }))
      .toEqual({ late_entry_minutes: 5, issues: ["TEACHER_LATE"] });
  });

  test("round-trips through readSessionIssues", () => {
    const stored = toStoredSessionIssues({ issues: ["SESSION_LINK", "STUDENT_CONNECTION"], details: "x", legacy: { a: 1 } });
    expect(readSessionIssues(stored)).toEqual({ issues: ["STUDENT_CONNECTION", "SESSION_LINK"], details: "x", legacy: { a: 1 } });
  });
});

describe("sessionIssuesSchema (API input)", () => {
  test("accepts the structured shape and an empty object", () => {
    expect(sessionIssuesSchema.safeParse({ issues: ["OTHER"], details: "Explained in notes" }).success).toBe(true);
    expect(sessionIssuesSchema.safeParse({}).success).toBe(true);
  });

  test("accepts preserved legacy keys", () => {
    expect(sessionIssuesSchema.safeParse({ late_entry_minutes: 5, issues: ["STUDENT_LATE"] }).success).toBe(true);
  });

  test.each([
    [{ issues: ["NOT_AN_ISSUE"] }],
    [{ issues: "STUDENT_LATE" }],
    [{ details: 5 }],
    [{ details: "x".repeat(SESSION_ISSUE_DETAILS_MAX + 1) }],
  ])("rejects %o", (input) => {
    expect(sessionIssuesSchema.safeParse(input).success).toBe(false);
  });
});

describe("sessionIssuesWriteValue (what the report API writes)", () => {
  test("absent from the request: leave the stored value unchanged (older clients)", () => {
    expect(sessionIssuesWriteValue(undefined)).toBeUndefined();
  });

  test("everything unchecked: clear the stored value", () => {
    expect(sessionIssuesWriteValue({})).toBeNull();
    expect(sessionIssuesWriteValue({ issues: [], details: " " })).toBeNull();
  });

  test("selections are normalized before storage", () => {
    expect(sessionIssuesWriteValue({ issues: ["OTHER", "STUDENT_LATE", "OTHER"], details: " Echo " }))
      .toEqual({ issues: ["STUDENT_LATE", "OTHER"], details: "Echo" });
  });
});
