/** @jest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AdminTrialsPage from "../app/[locale]/admin/trials/page";
import TrialManagementPanel from "../app/[locale]/admin/trial-management-panel";
import { requireRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";

jest.mock("../app/_components/dashboard-shell", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("../app/_components/ui/page-header", () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
jest.mock("../app/_components/ui/empty-state", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("../lib/dal", () => ({ requireRoles: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    trialEntitlement: { findMany: jest.fn() },
    report: { findMany: jest.fn() },
    trialConversion: { findMany: jest.fn() },
    teacher: { findMany: jest.fn() },
  },
}));
jest.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
jest.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: jest.fn() }),
}));

// jsdom has no layout engine and omits scrollIntoView; the panel scrolls the schedule form into view.
beforeAll(() => {
  Element.prototype.scrollIntoView = jest.fn();
});

test("staff trial dashboard exposes schedule and reject actions for pending requests", async () => {
  jest.mocked(requireRoles).mockResolvedValue({
    id: "admin-1",
    academyId: "academy-1",
    role: "ADMIN",
    displayName: "Admin",
    timezone: "Africa/Cairo",
  } as never);
  jest.mocked(prisma.trialEntitlement.findMany).mockResolvedValue([
    {
      id: "entitlement-1",
      studentId: "student-1",
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantReason: null,
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      student: { id: "student-1", user: { displayName: "Legacy Student", phone: null } },
      bookingRequests: [{
        id: "request-1",
        preferredStartAt: new Date("2026-12-10T10:00:00.000Z"),
        timezone: "Africa/Cairo",
        status: "PENDING",
        decisionReason: null,
      }],
      trialSessions: [],
      events: [],
    },
  ] as never);
  jest.mocked(prisma.report.findMany).mockResolvedValue([] as never);
  jest.mocked(prisma.trialConversion.findMany).mockResolvedValue([] as never);
  jest.mocked(prisma.teacher.findMany).mockResolvedValue([] as never);

  render(await AdminTrialsPage());

  expect(screen.getByRole("button", { name: "schedule" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "rejectRequest" })).toBeTruthy();
});

test("direct scheduling sends a reason when the selected teacher lacks an active assignment", async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ data: { id: "session-1" } }),
  });
  global.fetch = fetchMock;
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  render(<TrialManagementPanel
    initialItems={[{
      id: "entitlement-1",
      studentId: "student-1",
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantReason: null,
      createdAt: new Date().toISOString(),
      student: { id: "student-1", user: { displayName: "Legacy Student", phone: null } },
      bookingRequests: [],
      trialSessions: [],
      events: [],
    }]}
    initialCursor={null}
    teachers={[{
      id: "teacher-1",
      displayName: "Teacher One",
      subjects: [{ id: "subject-1", nameAr: "Arabic", nameEn: "Arabic" }],
    }]}
    conversions={[]}
    role="ADMIN"
    timeZone="Africa/Cairo"
    now={new Date().toISOString()}
  />);

  fireEvent.click(screen.getByRole("button", { name: "directSchedule" }));
  fireEvent.change(screen.getByLabelText("teacher"), { target: { value: "teacher-1" } });
  fireEvent.change(screen.getByLabelText("subject"), { target: { value: "subject-1" } });
  fireEvent.change(screen.getByLabelText("start"), { target: { value: toLocalInput(start) } });
  fireEvent.change(screen.getByLabelText("end"), { target: { value: toLocalInput(end) } });
  fireEvent.change(screen.getByLabelText("zoomLink"), { target: { value: "https://zoom.us/j/12345678901" } });
  fireEvent.change(screen.getByLabelText("assignmentOverrideReason"), {
    target: { value: "Student has no active teacher assignment" },
  });
  fireEvent.click(screen.getByRole("button", { name: "saveSchedule" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual(expect.objectContaining({
    action: "SCHEDULE",
    entitlementId: "entitlement-1",
    assignmentOverrideReason: "Student has no active teacher assignment",
  }));
});

test("direct scheduling explains when a teacher-assignment override reason is required", async () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: { code: "STUDENT_NOT_ASSIGNED_TO_TEACHER_SUBJECT" } }),
  });
  global.fetch = fetchMock;
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toLocalInput = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  render(<TrialManagementPanel
    initialItems={[{
      id: "entitlement-1",
      studentId: "student-1",
      source: "AUTOMATIC_NEW_STUDENT",
      status: "AVAILABLE",
      grantReason: null,
      createdAt: new Date().toISOString(),
      student: { id: "student-1", user: { displayName: "Legacy Student", phone: null } },
      bookingRequests: [],
      trialSessions: [],
      events: [],
    }]}
    initialCursor={null}
    teachers={[{
      id: "teacher-1",
      displayName: "Teacher One",
      subjects: [{ id: "subject-1", nameAr: "Arabic", nameEn: "Arabic" }],
    }]}
    conversions={[]}
    role="ADMIN"
    timeZone="Africa/Cairo"
    now={new Date().toISOString()}
  />);

  fireEvent.click(screen.getByRole("button", { name: "directSchedule" }));
  fireEvent.change(screen.getByLabelText("teacher"), { target: { value: "teacher-1" } });
  fireEvent.change(screen.getByLabelText("subject"), { target: { value: "subject-1" } });
  fireEvent.change(screen.getByLabelText("start"), { target: { value: toLocalInput(start) } });
  fireEvent.change(screen.getByLabelText("end"), { target: { value: toLocalInput(end) } });
  fireEvent.change(screen.getByLabelText("zoomLink"), { target: { value: "https://zoom.us/j/12345678901" } });
  fireEvent.click(screen.getByRole("button", { name: "saveSchedule" }));

  expect((await screen.findByRole("alert")).textContent).toBe("assignmentOverrideRequired");
});
