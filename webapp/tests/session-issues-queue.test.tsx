/** @jest-environment jsdom */
/**
 * Session Issues in the staff review queue: selected issues show as readable labels in the reviewer's
 * language, details as text; an older report's free-form entries stay visible as before.
 */
import { render, screen } from "@testing-library/react";

import ReportsQueuePanel, { type QueueReport } from "../app/_components/reports-queue/reports-queue-panel";
import { SESSION_REPORT_CONTENT } from "../lib/reports/report-language";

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

const en = SESSION_REPORT_CONTENT.en;
const ar = SESSION_REPORT_CONTENT.ar;

function renderWith(operationalEvents: Record<string, unknown> | null, locale: "en" | "ar" = "en") {
  const report: QueueReport = {
    id: "report-1", sessionId: "session-1", teacherId: "teacher-1", teacherName: "Teacher", studentName: "Student",
    subjectName: "Arabic", sessionType: "PRIVATE", scheduledStart: "2026-11-30T10:00:00.000Z",
    scheduledEnd: "2026-11-30T11:00:00.000Z", submittedAt: "2026-11-30T11:05:00.000Z", attendanceOutcome: "ATTENDED",
    classRemark: "good", summary: "Lesson summary", homework: "Read a page", notes: null, operationalEvents,
    hasLateFlag: false, attachments: [],
  };
  return render(
    <ReportsQueuePanel reports={[report]} metrics={{ pending: 1, flagged: 0, approvedToday: 0 }}
      teachers={[{ id: "teacher-1", name: "Teacher" }]} filters={{}} role="ADMIN" locale={locale} timeZone="Africa/Cairo" />,
  );
}

test("structured issues show as labels, with the details", () => {
  renderWith({ issues: ["STUDENT_LATE", "SESSION_LINK"], details: "Link expired at start" });
  expect(screen.getByText("operationalEvents")).toBeTruthy();
  expect(screen.getByText(en.sessionIssueOptions.STUDENT_LATE)).toBeTruthy();
  expect(screen.getByText(en.sessionIssueOptions.SESSION_LINK)).toBeTruthy();
  expect(screen.getByText("Link expired at start")).toBeTruthy();
  expect(screen.queryByText(/STUDENT_LATE/)).toBeNull();
});

test("labels follow the reviewer's language", () => {
  renderWith({ issues: ["AUDIO_VIDEO"] }, "ar");
  expect(screen.getByText(ar.sessionIssueOptions.AUDIO_VIDEO)).toBeTruthy();
});

test("an older report's free-form entries stay visible", () => {
  renderWith({ late_entry_minutes: 5 });
  expect(screen.getByText(en.sessionIssuesLegacyLabel)).toBeTruthy();
  expect(screen.getByText("late_entry_minutes")).toBeTruthy();
});

test("nothing recorded shows no section", () => {
  renderWith({});
  expect(screen.queryByText("operationalEvents")).toBeNull();
});
