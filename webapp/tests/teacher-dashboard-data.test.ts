/**
 * Teacher dashboard data (owner, 2026-12-06): countdown to the next session and the
 * teacher's own upcoming sessions without a valid Zoom link.
 */
import { countdownParts } from "../lib/dashboard/countdown";
import { getTeacherReportsToWrite, getTeacherSessionsMissingZoom } from "../lib/dashboard/teacher-overview";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({ prisma: { session: { findMany: jest.fn() }, sessionReportReopening: { findMany: jest.fn().mockResolvedValue([]) } } }));

const minute = 60 * 1000;

describe("countdownParts", () => {
  const now = new Date("2026-12-06T10:00:00Z");
  test.each([
    [135, { state: "soon", hours: 2, minutes: 15 }],
    [5, { state: "soon", hours: 0, minutes: 5 }],
    [0.5, { state: "soon", hours: 0, minutes: 1 }],
    [-10, { state: "started", hours: 0, minutes: 0 }],
    [3 * 24 * 60, { state: "later", hours: 72, minutes: 0 }],
  ])("%p minutes ahead", (offset, expected) => {
    expect(countdownParts(new Date(now.getTime() + offset * minute), now)).toEqual(expected);
  });
});

describe("getTeacherSessionsMissingZoom", () => {
  test("keeps the teacher's next 7 days of scheduled sessions whose link is missing or invalid", async () => {
    const now = new Date("2026-12-06T10:00:00Z");
    jest.mocked(prisma.session.findMany).mockResolvedValue([
      { id: "none", scheduledStart: now, zoomJoinUrl: null, subject: { nameAr: "a", nameEn: "a" } },
      { id: "bad", scheduledStart: now, zoomJoinUrl: "https://example.com/meet", subject: { nameAr: "b", nameEn: "b" } },
      { id: "ok", scheduledStart: now, zoomJoinUrl: "https://us02web.zoom.us/j/12345678901", subject: { nameAr: "c", nameEn: "c" } },
    ] as never);

    const rows = await getTeacherSessionsMissingZoom("teacher-1", now);

    expect(rows.map((row) => row.id)).toEqual(["none", "bad"]);
    const where = jest.mocked(prisma.session.findMany).mock.calls[0][0]!.where;
    expect(where).toEqual({
      teacherId: "teacher-1",
      status: "SCHEDULED",
      scheduledStart: { gte: now, lt: new Date(now.getTime() + 7 * 24 * 60 * minute) },
    });
  });
});

describe("getTeacherReportsToWrite", () => {
  test("a missing report past the 7-day window drops off; a rejected one stays to be corrected", async () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const session = (id: string, endedDaysAgo: number, reports: { studentId: string; status: string; rejectionReason: string | null }[]) => ({
      id,
      scheduledStart: new Date(now.getTime() - endedDaysAgo * 86_400_000 - 3_600_000),
      scheduledEnd: new Date(now.getTime() - endedDaysAgo * 86_400_000),
      subject: { nameAr: "قرآن", nameEn: "Quran" },
      students: [{ studentId: "st1", student: { user: { displayName: "Omar" } } }],
      reports,
    });
    jest.mocked(prisma.session.findMany).mockResolvedValue([
      session("recent", 2, []),
      session("expired", 9, []),
      session("rejected-old", 12, [{ studentId: "st1", status: "REJECTED", rejectionReason: "Fix it" }]),
    ] as never);
    const items = await getTeacherReportsToWrite("teacher-1", now);
    expect(items.map((item) => [item.sessionId, item.state])).toEqual([
      ["rejected-old", "rejected"],
      ["recent", "missing"],
    ]);
  });
});
