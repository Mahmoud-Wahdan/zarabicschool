/**
 * Consolidated teacher report reminder (Batch 5 B5-08; owner final directive D6): one WhatsApp per teacher and
 * academy-local day at 11:00 PM in the academy's configured time zone (not the teacher's), listing every missing session report still inside the 7-day submission window —
 * never sent when nothing is missing.
 */
import {
  buildTeacherReportDigest,
  composeReportDigest,
  planTeacherReportDigests,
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
    academySetting: { findUnique: jest.fn() },
  },
}));

const CAIRO = "Africa/Cairo";
// The academy is configured to Riyadh (UTC+3) while the teacher lives in Cairo (UTC+2): the digest follows the academy.
const RIYADH = "Asia/Riyadh";
const academyZone = () => jest.mocked(prisma.academySetting.findUnique).mockResolvedValue({ value: RIYADH } as never);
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
  const now = new Date("2026-12-06T21:30:00Z"); // 23:30 Cairo, after the 23:00 digest time
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(prisma.teacher.findFirst).mockResolvedValue({
      id: "t1",
      user: { displayName: "Hemmat", preferredLanguage: "en", timezone: CAIRO, isActive: true },
    } as never);
    academyZone();
  });

  test("is not sent when no report is missing", async () => {
    jest.mocked(prisma.session.findMany).mockResolvedValue([
      { id: "s1", scheduledStart: new Date("2026-12-06T17:00:00Z"), subject: { nameAr: "قرآن", nameEn: "Quran" }, students: [{ studentId: "st1", student: { user: { displayName: "Omar" } } }] },
    ] as never);
    jest.mocked(prisma.report.findMany).mockResolvedValue([{ sessionId: "s1", studentId: "st1" }] as never);
    await expect(buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", now)).resolves.toEqual({ kind: "skip", reason: "No missing session reports." });
  });

  test("is never sent before 11:00 PM in the academy's zone", async () => {
    const early = new Date("2026-12-06T19:59:00Z"); // 22:59 Riyadh (academy), 21:59 Cairo (teacher)
    await expect(buildTeacherReportDigest("teacher-user", "academy-1", "2026-12-06", early)).resolves.toEqual({
      kind: "defer",
      until: new Date("2026-12-06T20:00:00Z"), // 23:00 Riyadh
    });
  });

  test("lists only students without a report, within the 7-day window", async () => {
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
      OR: [{ status: { in: ["SCHEDULED", "COMPLETED"] } }, { status: "MISSED", missedSource: "AUTO" }],
      scheduledEnd: { gte: new Date("2026-11-29T21:30:00.000Z"), lte: now },
    });
  });
});

describe("planTeacherReportDigests", () => {
  beforeEach(() => jest.resetAllMocks());

  test("one job per teacher and academy-local day, due at 11:00 PM academy time, only for teachers with sessions in the window", async () => {
    const now = new Date("2026-12-06T08:00:00Z");
    academyZone();
    jest.mocked(prisma.teacher.findMany).mockResolvedValue([
      { id: "t1", academyId: "academy-1", user: { id: "teacher-user", timezone: CAIRO } },
    ] as never);
    await planTeacherReportDigests(now);
    expect(jest.mocked(prisma.teacher.findMany).mock.calls[0][0]!.where).toMatchObject({
      sessions: { some: { status: { not: "CANCELLED" }, scheduledEnd: { gte: new Date("2026-11-29T08:00:00Z") } } },
    });
    expect(prisma.notificationJob.createMany).toHaveBeenCalledWith({
      data: [{
        academyId: "academy-1",
        sessionId: null,
        recipientUserId: "teacher-user",
        kind: TEACHER_REPORT_DIGEST_KIND,
        dedupKey: `${TEACHER_REPORT_DIGEST_KIND}:t1:2026-12-06`,
        scheduledFor: new Date("2026-12-06T20:00:00Z"), // 23:00 Riyadh, not 23:00 Cairo
        payload: { localDate: "2026-12-06" },
      }],
      skipDuplicates: true,
    });
  });
});
