/** @jest-environment jsdom */
/**
 * Teacher home (teacher audit 2026-12-09, owner 2026-12-10): greeting and the next class first;
 * today's classes each with one honest state and its action; one "due to you" line linking to
 * My earnings; a 7-day strip opening days on My Schedule. No academy analytics table and no
 * embedded full calendar.
 */
import { render, screen, within } from "@testing-library/react";

import TeacherDashboard from "../app/[locale]/teacher/page";
import { prisma } from "../lib/prisma";

jest.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (ns: string) => (key: string, values?: Record<string, unknown>) =>
    values ? `${ns}.${key} ${JSON.stringify(values)}` : `${ns}.${key}`,
}));
jest.mock("../i18n/navigation", () => ({
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));
jest.mock("../lib/dal", () => ({
  requireRole: jest.fn().mockResolvedValue({ id: "teacher-user", academyId: "academy-1", role: "TEACHER", displayName: "Fatma Hassan", timezone: "Africa/Cairo" }),
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    teacher: { findUnique: jest.fn().mockResolvedValue({ id: "teacher-1" }) },
    session: { findMany: jest.fn() },
    monthlyReport: { findMany: jest.fn().mockResolvedValue([]) },
  },
}));
jest.mock("../lib/sessions/join-window", () => ({ getJoinWindowMinutes: jest.fn().mockResolvedValue(30) }));
jest.mock("../lib/reports/monthly", () => ({ eligibleMonthlyStudents: jest.fn().mockResolvedValue([]) }));
jest.mock("../lib/dashboard/teacher-overview", () => ({
  getTeacherNextSession: jest.fn().mockResolvedValue(null),
  getTeacherReportsToWrite: jest.fn().mockResolvedValue([]),
  getTeacherSessionsMissingZoom: jest.fn().mockResolvedValue([]),
}));
jest.mock("../lib/payroll/teacher-summary", () => ({
  getTeacherEarningsSummary: jest.fn().mockResolvedValue({
    currencies: [{ currency: "EGP", balanceMinor: 57500, monthEarnedMinor: 35000, todayEarnedMinor: 0, todayPaidMinutes: 0, monthPaidMinutes: 120, pendingMinor: 0, paidMinor: 30000, earnedMinor: 87500 }],
    status: "DUE",
    pendingWithoutRate: 0,
  }),
}));
jest.mock("../lib/reports/roster-status", () => ({
  getTeacherRosterReportStatuses: jest.fn().mockResolvedValue(new Map()),
  rosterKey: (sessionId: string, studentId: string) => `${sessionId}:${studentId}`,
}));
jest.mock("../app/_components/dashboard-shell", () => ({ __esModule: true, default: (props: { children: React.ReactNode }) => props.children }));
jest.mock("../app/_components/ui/page-header", () => ({ __esModule: true, default: (props: { title: string; subtitle?: string }) => <h1>{props.title}</h1> }));
jest.mock("../app/_components/session-join-link", () => ({ __esModule: true, default: () => "join" }));
jest.mock("../app/_components/announcements/announcements-widget", () => ({ __esModule: true, default: () => null }));

const db = jest.mocked(prisma, { shallow: false });

function session(id: string, start: Date, minutes: number) {
  return {
    id, status: "SCHEDULED", sessionType: "PRIVATE", scheduledStart: start, scheduledEnd: new Date(start.getTime() + minutes * 60_000),
    durationMinutes: minutes, missedSource: null, replacementForSessionId: null,
    subject: { nameAr: "قرآن", nameEn: "Quran" },
    students: [{ student: { id: `student-${id}`, user: { displayName: `Student ${id}` } }, trialSession: null }],
  };
}

describe("Teacher home", () => {
  afterEach(() => jest.useRealTimers());

  test("greets, lists today with one action per class, shows one money line and the week strip", async () => {
    // Midday in Cairo, so both classes fall on today whatever the machine's clock says.
    jest.useFakeTimers({ now: new Date("2026-12-10T10:00:00Z"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    const now = Date.now();
    db.session.findMany.mockResolvedValue([
      session("ended", new Date(now - 2 * 60 * 60_000), 30),
      session("live", new Date(now - 5 * 60_000), 60),
    ] as never);

    render(await TeacherDashboard());

    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/home\.greeting(Morning|Evening).*Fatma/);

    const today = screen.getByRole("heading", { name: "dashboard.teacher.todayTitle" }).closest("section")!;
    expect(within(today).getByText("dashboard.teacher.home.state.needsReport")).toBeTruthy();
    expect(within(today).getByRole("link", { name: /home\.writeReport/ }).getAttribute("href")).toBe("/teacher/sessions/ended/report?studentId=student-ended");
    expect(within(today).getByRole("link", { name: /home\.join/ }).getAttribute("href")).toBe("/api/sessions/live/join");
    expect(within(today).queryByText("sessions.statuses.SCHEDULED")).toBeNull();

    const due = screen.getByRole("heading", { name: "dashboard.teacher.home.dueTitle" }).closest("section")!;
    expect(within(due).getByRole("link", { name: /home\.dueLink/ }).getAttribute("href")).toBe("/teacher/payroll");
    expect(within(due).queryByText(/earnings\.month/)).toBeNull();

    const week = screen.getByRole("heading", { name: "dashboard.teacher.home.weekTitle" }).closest("section")!;
    expect(within(week).getAllByRole("listitem")).toHaveLength(7);

    expect(screen.queryByText(/activity\./)).toBeNull();
    expect(screen.queryByText("dashboard.teacher.weekTitle")).toBeNull();
  });
});
