/**
 * Consolidated teacher report reminder (owner directive 2026-12-06 §2): one WhatsApp per
 * teacher and local day, after the day's final session, listing every missing session
 * report still inside the 7-day submission window — never sent when nothing is missing.
 */
import {
  buildTeacherReportDigest,
  composeReportDigest,
  planTeacherReportDigests,
  REPORT_DIGEST_DELAY_MS,
  TEACHER_REPORT_DIGEST_KIND,
} from "../lib/notifications/report-digest";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    teacher: { findMany: jest.fn(), findFirst: jest.fn() },
    session: { findFirst: jest.fn(), findMany: jest.fn() },
    report: { findMany: jest.fn() },
    notificationJob: { createMany: jest.fn() },
  },
}));

const CAIRO = "Africa/Cairo";
const item = (overrides: Partial<Parameters<typeof composeReportDigest>[0]["items"][number]> = {}) => ({
  sessionId: "s1",
  studentId: "st1",
  studentName: "Omar",
  subjectAr: "قرآن",
  subjectEn: "Quran",
  scheduledStart: new Date("2026-12-06T13:30:00Z"),
  ...overrides,
});

describe("composeReportDigest", () => {
  test("English lists student, subject, 12-hour time and a link per report", () => {
    const text = composeReportDigest({
      name: "Hemmat",
      language: "en",
      timeZone: CAIRO,
      items: [item(), item({ sessionId: "s2", studentId: "st2", studentName: "Lina", subjectEn: "Arabic" })],
      link: (entry) => `https://app.test/en/teacher/sessions/${entry.sessionId}/report?studentId=${entry.studentId}`,
    });
    expect(text).toContain("2 session reports");
    expect(text).toContain("1. Omar · Quran · ");
    expect(text).toContain("03:30 PM");
    expect(text).toContain("https://app.test/en/teacher/sessions/s1/report?studentId=st1");
    expect(text).toContain("2. Lina · Arabic · ");
  });

  test("Arabic uses the Arabic subject name and ص/م", () => {
    const text = composeReportDigest({ name: "همت", language: "ar", timeZone: CAIRO, items: [item()], link: () => null });
    expect(text).toContain("1. Omar · قرآن · ");
    expect(text).toContain("03:30 م");
  });

  test("a long list is capped with a count of the rest", () => {
    const items = Array.from({ length: 13 }, (_, index) => item({ sessionId: `s${index}`, studentId: `st${index}` }));
    const text = composeReportDigest({ name: "T", language: "en", timeZone: CAIRO, items, link: () => null });
    expect(text).toContain("10. Omar");
    expect(text).not.toContain("11. Omar");
    expect(text).toContain("3 more");
  });
});

describe("buildTeacherReportDigest", () => {
  const now = new Date("2026-12-06T20:00:00Z"); // 22:00 Cairo
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(prisma.teacher.findFirst).mockResolvedValue({
      id: "t1",
      user: { displayName: "Hemmat", preferredLanguage: "en", timezone: CAIRO, isActive: true },
    } as never);
  });

  test("is not sent when no report is missing", async () => {
    jest.mocked(prisma.session.findFirst).mockResolvedValue({ scheduledEnd: new Date("2026-12-06T18:00:00Z") } as never);
    jest.mocked(prisma.session.findMany).mockResolvedValue([
      { id: "s1", scheduledStart: new Date("2026-12-06T17:00:00Z"), subject: { nameAr: "قرآن", nameEn: "Quran" }, students: [{ studentId: "st1", student: { user: { displayName: "Omar" } } }] },
    ] as never);
    jest.mocked(prisma.report.findMany).mockResolvedValue([{ sessionId: "s1", studentId: "st1" }] as never);
    await expect(buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", now)).resolves.toEqual({ kind: "skip", reason: "No missing session reports." });
  });

  test("defers when the day's final session now ends later than planned", async () => {
    const lateEnd = new Date("2026-12-06T19:45:00Z");
    jest.mocked(prisma.session.findFirst).mockResolvedValue({ scheduledEnd: lateEnd } as never);
    await expect(buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", now)).resolves.toEqual({
      kind: "defer",
      until: new Date(lateEnd.getTime() + REPORT_DIGEST_DELAY_MS),
    });
  });

  test("skips when the teacher no longer has a session that day", async () => {
    jest.mocked(prisma.session.findFirst).mockResolvedValue(null);
    await expect(buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", now)).resolves.toMatchObject({ kind: "skip" });
  });

  test("lists only students without a report, within the 7-day window", async () => {
    jest.mocked(prisma.session.findFirst).mockResolvedValue({ scheduledEnd: new Date("2026-12-06T18:00:00Z") } as never);
    jest.mocked(prisma.session.findMany).mockResolvedValue([
      {
        id: "s1",
        scheduledStart: new Date("2026-12-06T17:00:00Z"),
        subject: { nameAr: "قرآن", nameEn: "Quran" },
        students: [
          { studentId: "st1", student: { user: { displayName: "Omar" } } },
          { studentId: "st2", student: { user: { displayName: "Lina" } } },
        ],
      },
    ] as never);
    jest.mocked(prisma.report.findMany).mockResolvedValue([{ sessionId: "s1", studentId: "st1" }] as never);
    const result = await buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", now);
    expect(result.kind).toBe("send");
    if (result.kind !== "send") return;
    expect(result.text).toContain("Lina");
    expect(result.text).not.toContain("Omar");
    const where = jest.mocked(prisma.session.findMany).mock.calls[0][0]!.where as Record<string, unknown>;
    expect(where).toMatchObject({
      academyId: "academy-1",
      teacherId: "t1",
      status: { in: ["SCHEDULED", "COMPLETED"] },
      scheduledEnd: { gte: new Date("2026-11-29T20:00:00.000Z"), lte: now },
    });
  });
});

describe("planTeacherReportDigests", () => {
  beforeEach(() => jest.resetAllMocks());

  test("one job per teacher and local day, due 30 minutes after the final session", async () => {
    const now = new Date("2026-12-06T08:00:00Z");
    jest.mocked(prisma.teacher.findMany).mockResolvedValue([
      { id: "t1", academyId: "academy-1", user: { id: "teacher-user", timezone: CAIRO } },
      { id: "t2", academyId: "academy-1", user: { id: "idle-user", timezone: CAIRO } },
    ] as never);
    jest.mocked(prisma.session.findFirst)
      .mockResolvedValueOnce({ scheduledEnd: new Date("2026-12-06T18:00:00Z") } as never)
      .mockResolvedValueOnce(null);
    await planTeacherReportDigests(now);
    expect(prisma.notificationJob.createMany).toHaveBeenCalledWith({
      data: [{
        academyId: "academy-1",
        sessionId: null,
        recipientUserId: "teacher-user",
        kind: TEACHER_REPORT_DIGEST_KIND,
        dedupKey: `${TEACHER_REPORT_DIGEST_KIND}:t1:2026-12-06`,
        scheduledFor: new Date("2026-12-06T18:30:00Z"),
        payload: { localDate: "2026-12-06" },
      }],
      skipDuplicates: true,
    });
  });
});
