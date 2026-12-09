/** @jest-environment jsdom */
import { fireEvent, render, screen } from "@testing-library/react";
import ReportsQueuePanel, { type QueueReport } from "../app/_components/reports-queue/reports-queue-panel";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));
jest.mock("next/navigation", () => ({
  usePathname: () => "/admin/reports",
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));
jest.mock("../app/_components/sessions/click-timeline", () => () => null);

const report: QueueReport = {
  id: "report-1",
  sessionId: "session-1",
  teacherId: "teacher-1",
  teacherName: "Teacher",
  studentName: "Student",
  subjectName: "Arabic",
  sessionType: "PRIVATE",
  scheduledStart: "2026-11-30T10:00:00.000Z",
  scheduledEnd: "2026-11-30T11:00:00.000Z",
  submittedAt: "2026-11-30T11:05:00.000Z",
  attendanceOutcome: "ATTENDED",
  classRemark: "good",
  summary: "Lesson summary",
  homework: "Read a page",
  notes: null,
  operationalEvents: null,
  hasLateFlag: false,
  attachments: [],
};

function renderQueue(role: "ADMIN" | "SUPERVISOR") {
  return render(
    <ReportsQueuePanel
      reports={[report]}
      metrics={{ pending: 1, flagged: 0, approvedToday: 0 }}
      teachers={[{ id: "teacher-1", name: "Teacher" }]}
      filters={{}}
      role={role}
      locale="en"
      timeZone="Africa/Cairo"
    />,
  );
}

beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    json: async () => ({ error: { code: "NO_TEACHER_RATE", message: "Internal amount details" } }),
  });
});

test("Admin receives localized missing-rate guidance with a payroll settings link", async () => {
  renderQueue("ADMIN");
  fireEvent.click(screen.getByRole("button", { name: /approve/i }));

  expect(await screen.findByText("noTeacherRateAdmin")).toBeTruthy();
  expect(screen.getByRole("link", { name: "configureTeacherRate" }).getAttribute("href")).toBe("/admin/payroll#teacher-rate-settings");
  expect(screen.queryByText("Internal amount details")).toBeNull();
});

test("Supervisor receives non-financial Admin-intervention guidance without a settings link", async () => {
  renderQueue("SUPERVISOR");
  fireEvent.click(screen.getByRole("button", { name: /approve/i }));

  expect(await screen.findByText("noTeacherRateSupervisor")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "configureTeacherRate" })).toBeNull();
  expect(screen.queryByText("Internal amount details")).toBeNull();
});
