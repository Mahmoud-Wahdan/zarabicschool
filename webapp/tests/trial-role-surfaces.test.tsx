/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import GuardianDashboard from "../app/[locale]/guardian/page";
import TeacherSessionsPage from "../app/[locale]/teacher/sessions/page";
import TrialRequestForm from "../app/_components/trials/trial-request-form";
import TrialWorkflowCard from "../app/_components/trials/trial-workflow-card";
import { requireRole } from "../lib/dal";
import { prisma } from "../lib/prisma";

jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (namespace: string) => (key: string, values?: { minutes?: number }) =>
    namespace === "trial" && key === "duration"
      ? `Approved duration: ${values?.minutes} minutes`
      : key,
}));
jest.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => (key: string) => key,
}));
jest.mock("../lib/dal", () => ({
  requireRole: jest.fn(),
  studentFinanceBlocked: jest.fn(),
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    student: { findMany: jest.fn(), findFirst: jest.fn() },
    session: { findMany: jest.fn() },
    sessionStudent: { findMany: jest.fn().mockResolvedValue([]) },
    teacher: { findFirst: jest.fn().mockResolvedValue(null) },
    trialEntitlement: { findFirst: jest.fn(), findMany: jest.fn() },
    report: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(),
  },
}));
// Per-child overview (2026-12-06) is covered in tests/family-overview.test.ts.
jest.mock("../lib/dashboard/family-overview", () => ({
  getChildOverviews: jest.fn(async (_academyId: string, ids: string[]) => ids.map((studentId) => ({
    studentId, nextSession: null, package: { state: "NONE", remaining: 0 }, attendance: { attended: 0, absent: 0 }, pendingInvoices: 0,
  }))),
  getLatestObjectives: jest.fn().mockResolvedValue(null),
}));
jest.mock("../lib/reports/visibility", () => ({ getReportForViewer: jest.fn() }));
jest.mock("../lib/reports/roster-status", () => ({
  getTeacherRosterReportStatuses: jest.fn().mockResolvedValue(new Map()),
  rosterKey: (sessionId: string, studentId: string) => `${sessionId}:${studentId}`,
}));
jest.mock("../lib/sessions/join-window", () => ({ getJoinWindowMinutes: jest.fn().mockResolvedValue(30) }));
jest.mock("../app/_components/dashboard-shell", () => ({
  __esModule: true,
  default: (props: { children: React.ReactNode }) => props.children,
}));
jest.mock("../app/_components/dashboard/activity-summary", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/dashboard/child-overview", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/announcements/announcements-widget", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/evaluations/evaluation-prompt-card", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/ui/page-header", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/ui/empty-state", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/reports/roster-report-action", () => ({
  __esModule: true,
  default: () => "existing report action",
}));
jest.mock("../app/_components/session-join-link", () => ({
  __esModule: true,
  default: () => "secure join",
}));
jest.mock("../i18n/navigation", () => ({
  Link: (props: { children: React.ReactNode }) => props.children,
}));
// Batch 5 B5-22 client forms need the app router; they are not what this test checks.
jest.mock("../app/_components/sessions/change-request-form", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/sessions/teacher-requests", () => ({ __esModule: true, default: () => null }));

test("trial request preserves the preferred wall-clock time in the selected timezone", async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { id: "request-1" } }),
  });
  global.fetch = fetchMock;

  render(<TrialRequestForm studentId="student-1" entitlementId="entitlement-1" />);
  fireEvent.change(screen.getByLabelText("preferredTime"), {
    target: { value: "2026-12-15T10:00" },
  });
  fireEvent.change(screen.getByLabelText("timezone"), {
    target: { value: "Asia/Tokyo" },
  });
  fireEvent.click(screen.getByRole("button", { name: "requestTrial" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
    studentId: "student-1",
    preferredStartAt: "2026-12-15T01:00:00.000Z",
    timezone: "Asia/Tokyo",
  });
});

test("trial request recovers from a network failure and prevents a duplicate after success", async () => {
  const fetchMock = jest.fn()
    .mockRejectedValueOnce(new Error("network unavailable"))
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ data: { id: "request-1" } }),
    });
  global.fetch = fetchMock;

  render(<TrialRequestForm studentId="student-1" entitlementId="entitlement-1" />);
  fireEvent.change(screen.getByLabelText("preferredTime"), {
    target: { value: "2026-12-15T10:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "requestTrial" }));
  expect((await screen.findByRole("alert")).textContent).toBe("requestFailed");

  fireEvent.click(screen.getByRole("button", { name: "requestTrial" }));
  expect((await screen.findByRole("status")).textContent).toBe("requestSubmitted");
  expect(screen.queryByRole("button", { name: "requestTrial" })).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("Guardian dashboard shows the trial request for the selected eligible child", async () => {  const children = [
    { id: "child-1", user: { displayName: "Child One" } },
    { id: "child-2", user: { displayName: "Child Two" } },
  ];
  jest.mocked(requireRole).mockResolvedValue({
    id: "guardian-1",
    academyId: "academy-1",
    role: "GUARDIAN",
    displayName: "Guardian",
    timezone: "Africa/Cairo",
  } as never);
  jest.mocked(prisma.student.findMany).mockResolvedValue(children as never);
  jest.mocked(prisma.student.findFirst).mockResolvedValue({
    subscriptions: [],
    _count: { sessionStudents: 0 },
    sessionStudents: [],
    reports: [],
  } as never);
  jest.mocked(prisma.trialEntitlement.findFirst).mockResolvedValue({ id: "entitlement-1" } as never);
  jest.mocked(prisma.trialEntitlement.findMany).mockResolvedValue([
    { id: "entitlement-1", studentId: "child-1", status: "AVAILABLE", bookingRequests: [], trialSessions: [] },
    { id: "entitlement-2", studentId: "child-2", status: "AVAILABLE", bookingRequests: [], trialSessions: [] },
  ] as never);
  jest.mocked(prisma.$transaction).mockImplementation(async (callback) => callback({
    trialEntitlement: {
      findFirst: jest.fn().mockResolvedValue({ id: "entitlement-1", source: "AUTOMATIC_NEW_STUDENT", status: "AVAILABLE" }),
      findMany: jest.fn().mockResolvedValue([
        { id: "entitlement-1", studentId: "child-1", status: "AVAILABLE", bookingRequests: [], trialSessions: [] },
        { id: "entitlement-2", studentId: "child-2", status: "AVAILABLE", bookingRequests: [], trialSessions: [] },
      ]),
    },
    invoice: { findFirst: jest.fn().mockResolvedValue(null) },
    subscriptionLedger: { findFirst: jest.fn().mockResolvedValue(null) },
  } as never) as never);

  const { rerender } = render(
  await GuardianDashboard({
    searchParams: Promise.resolve({ child: "child-1" }),
  })
);

expect(
  screen.getAllByRole("button", { name: "requestTrial" })
).toHaveLength(1);

expect(
  screen.getByText(/Child One.*feedback/)
).toBeTruthy();

rerender(
  await GuardianDashboard({
    searchParams: Promise.resolve({ child: "child-2" }),
  })
);

expect(
  screen.getAllByRole("button", { name: "requestTrial" })
).toHaveLength(1);

expect(
  screen.getByText(/Child Two.*feedback/)
).toBeTruthy();
});

test("scheduled trial details use the secure session join route and show the approved duration", () => {
  const now = new Date();
  const start = new Date(now.getTime() + 5 * 60 * 1000);
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  render(<TrialWorkflowCard
    entry={{
      studentId: "student-1",
      eligible: true,
      eligibilityReason: "ELIGIBLE",
      entitlement: {
        id: "entitlement-1",
        status: "SCHEDULED",
        bookingRequests: [],
        trialSessions: [{
          id: "trial-session-1",
          status: "SCHEDULED",
          completedAt: null,
          sessionStudent: {
            session: {
              id: "session-1",
              status: "SCHEDULED",
              scheduledStart: start.toISOString(),
              scheduledEnd: end.toISOString(),
              durationMinutes: 45,
              timezone: "Africa/Cairo",
              teacher: { user: { displayName: "Teacher One" } },
              subject: { nameAr: "العربية", nameEn: "Arabic" },
            },
          },
        }],
      },
    }}
    studentName="Student One"
    timeZone="Africa/Cairo"
    now={now.toISOString()}
    joinWindowMinutes={30}
  />);

  expect(screen.getByText(/Teacher One/)).toBeTruthy();
  expect(screen.getByText("Approved duration: 45 minutes")).toBeTruthy();
  const joinLink = screen.getByRole("link", { name: "join" });
  expect(joinLink.getAttribute("href")).toBe("/api/sessions/session-1/join");
  expect(document.body.textContent).not.toContain("zoom.us");
});

test("Teacher My Day identifies trial sessions and retains the existing report action", async () => {
  // An ended class: the report action appears once the class is over (teacher audit T-031).
  // Midday in Cairo, so the class is on "today" whatever the machine clock says.
  jest.useFakeTimers({ now: new Date("2026-12-10T10:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
  const start = new Date(Date.now() - 2 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 45 * 60 * 1000);
  jest.mocked(requireRole).mockResolvedValue({
    id: "teacher-user-1",
    academyId: "academy-1",
    role: "TEACHER",
    displayName: "Teacher One",
    timezone: "Africa/Cairo",
  } as never);
  jest.mocked(prisma.session.findMany).mockResolvedValue([{
    id: "session-1",
    status: "SCHEDULED",
    sessionType: "PRIVATE",
    scheduledStart: start,
    scheduledEnd: end,
    subject: { nameAr: "العربية", nameEn: "Arabic" },
    students: [{
      student: {
        id: "student-1",
        user: { displayName: "Trial Student" },
      },
      trialSession: { id: "trial-session-1" },
    }],
  }] as never);

  render(await TeacherSessionsPage());

  expect(screen.getAllByText("teacherSession").length).toBeGreaterThan(0);
  expect(document.body.textContent).toContain("existing report action");
  jest.useRealTimers();
});
