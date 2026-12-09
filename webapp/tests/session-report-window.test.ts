/**
 * Session report submission window (owner directive 2026-12-06 §4): 7 days from the
 * session. A first submission after that is refused; a report staff sent back
 * (REJECTED) can still be corrected so the session's approval/payroll can complete.
 */
import { POST } from "../app/api/sessions/[id]/students/[studentId]/report/route";
import { prisma } from "../lib/prisma";
import { sessionReportWindowOpen } from "../lib/reports/deadlines";

jest.mock("../lib/dal", () => ({
  requireApiRole: jest.fn().mockResolvedValue({ user: { id: "teacher-user", academyId: "academy-1", role: "TEACHER" }, error: null }),
  requireApiRoles: jest.fn(),
}));
jest.mock("../lib/request", () => ({ requireSameOrigin: () => null }));
jest.mock("../lib/reports/class-remarks", () => ({ getClassRemarks: jest.fn().mockResolvedValue(["Great"]) }));
jest.mock("../lib/reports/session1-ready", () => ({ isSession1ReportsReady: jest.fn().mockResolvedValue(false) }));
jest.mock("../lib/reports/selects", () => ({ reportRowSelect: jest.fn().mockResolvedValue({ id: true }) }));
jest.mock("../lib/reports/notifications", () => ({ enqueueReportSubmittedNotifications: jest.fn() }));
jest.mock("../lib/reports/session-completion", () => ({ completeSessionIfFullyReported: jest.fn(), lockSessionForReport: jest.fn() }));
jest.mock("../lib/reports/visibility", () => ({ getReportForViewer: jest.fn() }));
jest.mock("../lib/validation/management", () => ({
  sessionReportSchema: { safeParse: (data: unknown) => ({ success: true, data }) },
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    sessionStudent: { findFirst: jest.fn(), count: jest.fn().mockResolvedValue(1) },
    report: { findFirst: jest.fn(), count: jest.fn().mockResolvedValue(1) },
    teacher: { findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "teacher-1" }) },
    notificationJob: { updateMany: jest.fn() },
    sessionReportReopening: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(),
  },
}));

const SESSION = "11111111-1111-4111-8111-111111111111";
const STUDENT = "22222222-2222-4222-8222-222222222222";
const DAY = 24 * 60 * 60 * 1000;

function submit() {
  return POST(
    new Request(`http://localhost/api/sessions/${SESSION}/students/${STUDENT}/report`, {
      method: "POST",
      body: JSON.stringify({ classRemark: "Great", summary: "s", homework: "h", attendanceOutcome: "ATTENDED", language: "en" }),
    }),
    { params: Promise.resolve({ id: SESSION, studentId: STUDENT }) },
  );
}

function sessionEndedDaysAgo(days: number) {
  jest.mocked(prisma.sessionStudent.findFirst).mockResolvedValue({
    id: "ss1",
    session: { scheduledEnd: new Date(Date.now() - days * DAY), status: "COMPLETED" },
  } as never);
}

describe("sessionReportWindowOpen", () => {
  test("open through the 7th day after the scheduled end, closed after", () => {
    const end = new Date("2026-12-01T10:00:00Z");
    expect(sessionReportWindowOpen(end, new Date("2026-12-08T10:00:00Z"))).toBe(true);
    expect(sessionReportWindowOpen(end, new Date("2026-12-08T10:00:01Z"))).toBe(false);
  });
});

describe("POST session report", () => {
  beforeEach(() => {
    jest.mocked(prisma.$transaction).mockReset().mockResolvedValue({ id: "report-1" } as never);
  });

  test("a first submission more than 7 days after the session is refused", async () => {
    sessionEndedDaysAgo(8);
    jest.mocked(prisma.report.findFirst).mockResolvedValue(null);
    const response = await submit();
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "REPORT_WINDOW_CLOSED" } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  test("a first submission inside the window is accepted", async () => {
    sessionEndedDaysAgo(6);
    jest.mocked(prisma.report.findFirst).mockResolvedValue(null);
    const response = await submit();
    expect(response.status).toBe(201);
  });

  test("a rejected report can still be corrected after the window", async () => {
    sessionEndedDaysAgo(20);
    jest.mocked(prisma.report.findFirst).mockResolvedValue({ id: "report-1", status: "REJECTED" } as never);
    const response = await submit();
    expect(response.status).toBe(200);
  });
});
