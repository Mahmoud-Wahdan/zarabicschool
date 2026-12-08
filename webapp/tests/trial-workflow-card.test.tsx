/** @jest-environment jsdom */
import { render, screen } from "@testing-library/react";
import TrialWorkflowCard from "../app/_components/trials/trial-workflow-card";
import type { TrialDashboardEntry } from "../lib/trials/dashboard";

jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
jest.mock("../i18n/navigation", () => ({ Link: () => null }));
jest.mock("../app/_components/session-request-form", () => () => null);
jest.mock("../app/_components/trials/trial-request-form", () => () => null);

function show(entitlementStatus: string, occurrenceStatus: string, requestStatus: string) {
  const entry: TrialDashboardEntry = {
    studentId: "student", eligible: entitlementStatus === "AVAILABLE", eligibilityReason: "TRIAL_HISTORY",
    entitlement: {
      id: "trial", status: entitlementStatus,
      bookingRequests: [{ id: "request", status: requestStatus, preferredStartAt: "2026-12-10T08:00:00Z", timezone: "Africa/Cairo" }],
      trialSessions: [{ id: "occurrence", status: occurrenceStatus, completedAt: null, sessionStudent: { session: {
        id: "session", status: occurrenceStatus, scheduledStart: "2026-12-10T10:00:00Z", scheduledEnd: "2026-12-10T10:30:00Z",
        durationMinutes: 30, timezone: "Africa/Cairo", teacher: { user: { displayName: "Teacher" } }, subject: { nameAr: "", nameEn: "Arabic" },
      } } }],
    },
  };
  return render(<TrialWorkflowCard entry={entry} now="2026-12-01T10:00:00Z" timeZone="Asia/Tokyo" joinWindowMinutes={15} />);
}

test("confirmed time uses the viewer's timezone when staff scheduled in another zone", () => {
  show("SCHEDULED", "SCHEDULED", "APPROVED");
  const schedule = screen.getByText(/confirmedTime/);
  // 12-hour display (owner 2026-12-06 §3); still the viewer zone, not the scheduler's.
  expect(schedule.textContent).toContain("07:00 PM");
  expect(schedule.textContent).toContain("Asia/Tokyo");
});

test("a fresh pending request takes precedence over a previously cancelled class", () => {
  show("AVAILABLE", "CANCELLED", "PENDING");
  expect(screen.getByText("statuses.PENDING")).toBeTruthy();
  expect(screen.queryByText(/confirmedTime/)).toBeNull();
});

test("a closed absence shows the staff decision even though the occurrence retains its historical outcome", () => {
  show("CLOSED", "REVIEW_REQUIRED", "APPROVED");
  expect(screen.getByText("statuses.CLOSED")).toBeTruthy();
});
