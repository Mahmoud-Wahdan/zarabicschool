/** @jest-environment jsdom */
/**
 * Teacher My Schedule and student session history pages (owner, 2026-12-09): Today/Tomorrow by default,
 * compact filters with Reset, View → the student's own history; history is server-scoped (404 otherwise),
 * shows only that student's row, and paginates.
 */
import { render, screen } from "@testing-library/react";

import TeacherCalendarPage from "../app/[locale]/teacher/calendar/page";
import TeacherSessionsPage from "../app/[locale]/teacher/sessions/page";
import TeacherStudentSessionsPage from "../app/[locale]/teacher/students/[studentId]/sessions/page";
import { prisma } from "../lib/prisma";

jest.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (ns: string) => (key: string, values?: Record<string, unknown>) =>
    values ? `${ns}.${key} ${JSON.stringify(values)}` : `${ns}.${key}`,
}));
jest.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
jest.mock("../i18n/navigation", () => ({
  redirect: jest.fn((target: unknown) => { throw Object.assign(new Error("NEXT_REDIRECT"), { target }); }),
  Link: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a>,
}));
jest.mock("../lib/dal", () => ({
  requireRole: jest.fn().mockResolvedValue({ id: "teacher-user", academyId: "academy-1", role: "TEACHER", displayName: "T", timezone: "Africa/Cairo" }),
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    session: { findMany: jest.fn(), count: jest.fn() },
    sessionStudent: { findMany: jest.fn(), findFirst: jest.fn() },
    teacher: { findFirst: jest.fn().mockResolvedValue(null) },
  },
}));
jest.mock("../lib/reports/roster-status", () => ({
  getTeacherRosterReportStatuses: jest.fn().mockResolvedValue(new Map()),
  rosterKey: (sessionId: string, studentId: string) => `${sessionId}:${studentId}`,
}));
jest.mock("../lib/sessions/join-window", () => ({ getJoinWindowMinutes: jest.fn().mockResolvedValue(30) }));
jest.mock("../app/_components/dashboard-shell", () => ({ __esModule: true, default: (props: { children: React.ReactNode }) => props.children }));
jest.mock("../app/_components/ui/page-header", () => ({ __esModule: true, default: (props: { title: string }) => <h1>{props.title}</h1> }));
jest.mock("../app/_components/reports/roster-report-action", () => ({ __esModule: true, default: () => "report action" }));
jest.mock("../app/_components/session-join-link", () => ({ __esModule: true, default: () => "join" }));
jest.mock("../app/_components/session-request-form", () => ({ __esModule: true, default: () => "request form" }));
jest.mock("../app/_components/sessions/change-request-form", () => ({ __esModule: true, default: () => "change form" }));
jest.mock("../app/_components/sessions/teacher-requests", () => ({ __esModule: true, default: () => null }));
jest.mock("../app/_components/calendar/sessions-calendar", () => ({ __esModule: true, default: (props: { baseQuery?: Record<string, string> }) => `week calendar ${JSON.stringify(props.baseQuery)}` }));
jest.mock("../lib/dashboard/calendar-range", () => ({
  calendarPeriod: () => ({ weekStart: "2026-12-05", grid: null, range: { start: new Date(), end: new Date() } }),
  getCalendarRangeSessions: jest.fn().mockResolvedValue([]),
}));

const db = jest.mocked(prisma, { shallow: false });
const STUDENT = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

function session(id: string, start: Date, students = [{ id: STUDENT, name: "Adam Adi" }]) {
  return {
    id, status: "SCHEDULED", sessionType: "PRIVATE", scheduledStart: start, scheduledEnd: new Date(start.getTime() + 30 * 60_000),
    durationMinutes: 30, missedSource: null, replacementForSessionId: null,
    subject: { nameAr: "قرآن", nameEn: "Quran" },
    students: students.map((s) => ({ student: { id: s.id, user: { displayName: s.name } }, trialSession: null })),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  db.sessionStudent.findMany.mockResolvedValue([{ student: { id: STUDENT, user: { displayName: "Adam Adi" } } }] as never);
});

describe("My Schedule", () => {
  test("default: Today's and Tomorrow's classes only, each card with a View link to the student's history", async () => {
    const soon = new Date(Date.now() + 60 * 60_000);
    db.session.findMany.mockResolvedValue([session("s1", soon)] as never);
    render(await TeacherSessionsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading", { name: "sessions.teacher.today" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "sessions.teacher.tomorrow" })).toBeTruthy();
    expect(screen.queryByText("sessions.teacher.upcoming")).toBeNull();
    const view = screen.getByRole("link", { name: /sessions\.teacher\.viewLabel/ });
    expect(view.getAttribute("href")).toBe(`/teacher/students/${STUDENT}/sessions`);
    // Teacher audit T-031: a future class shows when joining opens, never a disabled "write report".
    expect(screen.getByText(/sessions\.teacher\.opensAt/)).toBeTruthy();
    expect(screen.queryByText("report action")).toBeNull();
    expect(screen.queryByRole("link", { name: /sessions\.teacher\.reset/ })).toBeNull();
    // Today starts at local midnight; the query spans today and tomorrow only.
    const where = db.session.findMany.mock.calls[0][0]!.where as { scheduledStart: { gte: Date; lt: Date } };
    expect(where.scheduledStart.lt.getTime() - where.scheduledStart.gte.getTime()).toBe(48 * 60 * 60_000);
  });

  test("a chosen date shows that day, keeps the student filter, and offers Reset", async () => {
    db.session.findMany.mockResolvedValue([] as never);
    render(await TeacherSessionsPage({ searchParams: Promise.resolve({ date: "2026-12-20", student: STUDENT }) }));
    expect(screen.getByRole("heading", { name: /sessions\.teacher\.dateResults/ })).toBeTruthy();
    expect(screen.getByText("sessions.teacher.dateEmpty")).toBeTruthy();
    expect(screen.getByRole("link", { name: /sessions\.teacher\.reset/ }).getAttribute("href")).toBe("/teacher/sessions");
    expect(db.session.findMany.mock.calls[0][0]!.where).toMatchObject({
      scheduledStart: { gte: new Date("2026-12-19T22:00:00Z"), lt: new Date("2026-12-20T22:00:00Z") },
      students: { some: { studentId: STUDENT } },
    });
  });
});

describe("My Schedule · Week tab (merged weekly calendar)", () => {
  test("tab=week shows the week/month/table calendar and keeps the tab on its links", async () => {
    db.teacher.findFirst.mockResolvedValueOnce({ id: "teacher-1" } as never);
    render(await TeacherSessionsPage({ searchParams: Promise.resolve({ tab: "week" }) }));
    expect(screen.getByText('week calendar {"tab":"week"}')).toBeTruthy();
    expect(screen.getByRole("link", { name: /teacher\.tabWeek/ }).getAttribute("aria-current")).toBe("page");
    expect(db.session.findMany).not.toHaveBeenCalled();
  });

  test("the old weekly calendar address redirects to the Week tab, keeping the week", async () => {
    await expect(TeacherCalendarPage({ searchParams: Promise.resolve({ week: "2026-12-05" }) })).rejects.toMatchObject({
      target: { href: { pathname: "/teacher/sessions", query: { tab: "week", week: "2026-12-05" } } },
    });
  });
});

describe("Student session history", () => {
  test("a student without a session with this teacher is a 404", async () => {
    db.sessionStudent.findFirst.mockResolvedValue(null);
    await expect(TeacherStudentSessionsPage({ params: Promise.resolve({ studentId: OTHER }), searchParams: Promise.resolve({}) }))
      .rejects.toThrow("NEXT_NOT_FOUND");
    expect(db.session.findMany).not.toHaveBeenCalled();
  });

  test("shows the student's sessions with back link, tabs, no View loop, and pagination", async () => {
    db.sessionStudent.findFirst.mockResolvedValue({ student: { id: STUDENT, user: { displayName: "Adam Adi" } } } as never);
    db.session.count.mockResolvedValue(25);
    db.session.findMany.mockResolvedValue([session("s1", new Date(Date.now() - 86_400_000))] as never);
    render(await TeacherStudentSessionsPage({ params: Promise.resolve({ studentId: STUDENT }), searchParams: Promise.resolve({}) }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Adam Adi");
    expect(screen.getByRole("link", { name: /studentHistory\.back/ }).getAttribute("href")).toBe("/teacher/sessions");
    expect(screen.getByRole("link", { name: "sessions.studentHistory.previous" }).getAttribute("href")).toBe(`/teacher/students/${STUDENT}/sessions?when=previous`);
    expect(screen.queryByRole("link", { name: /viewLabel/ })).toBeNull();
    expect(screen.getByText("report action")).toBeTruthy();
    expect(screen.getByRole("link", { name: "sessions.studentHistory.nextPage" }).getAttribute("href")).toBe(`/teacher/students/${STUDENT}/sessions?page=2`);
  });
});
