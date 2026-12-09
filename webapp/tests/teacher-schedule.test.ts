/**
 * Teacher My Schedule redesign (owner, 2026-12-09): Today and Tomorrow by default, compact Date/Student
 * filters, and a student-specific session history behind each card's View button. Every query is scoped on
 * the server to the signed-in teacher in their academy; a student the teacher never taught is not found.
 */
import {
  getTeacherScheduleSessions,
  getTeacherScheduleStudents,
  getTeacherStudentHistory,
  HISTORY_PAGE_SIZE,
  localDayRange,
  localYmd,
  nextYmd,
  parseHistoryFilters,
  parseScheduleFilters,
  sessionKind,
} from "../lib/sessions/teacher-schedule";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    session: { findMany: jest.fn(), count: jest.fn() },
    sessionStudent: { findFirst: jest.fn(), findMany: jest.fn() },
  },
}));

const db = jest.mocked(prisma, { shallow: false });
const teacher = { id: "teacher-user", academyId: "academy-1" };
const STUDENT = "22222222-2222-4222-8222-222222222222";
const scope = { academyId: "academy-1", teacher: { userId: "teacher-user" } };

beforeEach(() => {
  jest.clearAllMocks();
  db.session.findMany.mockResolvedValue([]);
  db.session.count.mockResolvedValue(0);
});

describe("filters", () => {
  test("a valid date and student are kept", () => {
    expect(parseScheduleFilters({ date: "2026-12-09", student: STUDENT })).toEqual({ date: "2026-12-09", studentId: STUDENT });
  });

  test.each([
    [{ date: "2026-13-40", student: "x" }],
    [{ date: "09/12/2026" }],
    [{ date: ["2026-12-09", "2026-12-10"] }],
    [{}],
  ])("invalid or missing values fall back to the default view: %o", (params) => {
    expect(parseScheduleFilters(params)).toEqual({ date: null, studentId: null });
  });

  test("history filters: upcoming by default; a known status, a valid date and a page ≥ 1", () => {
    expect(parseHistoryFilters({})).toEqual({ when: "upcoming", date: null, status: null, page: 1 });
    expect(parseHistoryFilters({ when: "previous", status: "MISSED", date: "2026-12-01", page: "3" }))
      .toEqual({ when: "previous", date: "2026-12-01", status: "MISSED", page: 3 });
    expect(parseHistoryFilters({ when: "x", status: "PAID", page: "-2" })).toEqual({ when: "upcoming", date: null, status: null, page: 1 });
  });
});

describe("local days", () => {
  test("today and tomorrow follow the viewer's time zone", () => {
    const now = new Date("2026-12-09T23:30:00Z"); // 01:30 on the 10th in Cairo
    expect(localYmd(now, "Africa/Cairo")).toBe("2026-12-10");
    expect(nextYmd("2026-12-31")).toBe("2027-01-01");
  });

  test("a local day is converted to its UTC range", () => {
    expect(localDayRange("2026-12-10", "Africa/Cairo")).toEqual({
      start: new Date("2026-12-09T22:00:00Z"),
      end: new Date("2026-12-10T22:00:00Z"),
    });
  });
});

describe("session kind", () => {
  test("trial for the student's trial booking, makeup for a replacement, otherwise regular", () => {
    const base = { replacementForSessionId: null, students: [{ student: { id: STUDENT }, trialSession: null }] };
    expect(sessionKind(base, STUDENT)).toBe("REGULAR");
    expect(sessionKind({ ...base, replacementForSessionId: "s0" }, STUDENT)).toBe("MAKEUP");
    expect(sessionKind({ ...base, students: [{ student: { id: STUDENT }, trialSession: { id: "t1" } }] }, STUDENT)).toBe("TRIAL");
  });
});

describe("My Schedule query", () => {
  test("only the teacher's sessions in the range, oldest first", async () => {
    const range = { start: new Date("2026-12-09T22:00:00Z"), end: new Date("2026-12-11T22:00:00Z") };
    await getTeacherScheduleSessions(teacher, range, null);
    const args = db.session.findMany.mock.calls[0][0]!;
    expect(args.where).toEqual({ ...scope, scheduledStart: { gte: range.start, lt: range.end } });
    expect(args.orderBy).toEqual({ scheduledStart: "asc" });
  });

  test("the student filter narrows inside the teacher's scope", async () => {
    const range = { start: new Date(0), end: new Date(1) };
    await getTeacherScheduleSessions(teacher, range, STUDENT);
    expect(db.session.findMany.mock.calls[0][0]!.where).toEqual({
      ...scope, scheduledStart: { gte: range.start, lt: range.end }, students: { some: { studentId: STUDENT } },
    });
  });

  test("the student list contains only students this teacher has had sessions with, by name", async () => {
    db.sessionStudent.findMany.mockResolvedValue([
      { student: { id: "b", user: { displayName: "Zaid" } } },
      { student: { id: "a", user: { displayName: "Adam" } } },
    ] as never);
    expect(await getTeacherScheduleStudents(teacher)).toEqual([{ id: "a", name: "Adam" }, { id: "b", name: "Zaid" }]);
    const args = db.sessionStudent.findMany.mock.calls[0][0]!;
    expect(args.where).toEqual({ session: scope });
    expect(args.distinct).toEqual(["studentId"]);
  });
});

describe("student session history", () => {
  const now = new Date("2026-12-09T10:00:00Z");

  test("a student the teacher never taught is not found (server-side)", async () => {
    db.sessionStudent.findFirst.mockResolvedValue(null);
    expect(await getTeacherStudentHistory(teacher, STUDENT, parseHistoryFilters({}), now, "Africa/Cairo")).toBeNull();
    expect(db.sessionStudent.findFirst.mock.calls[0][0]!.where).toEqual({ studentId: STUDENT, session: scope });
    expect(db.session.findMany).not.toHaveBeenCalled();
  });

  test("an invalid student id is not found without a query", async () => {
    expect(await getTeacherStudentHistory(teacher, "not-a-uuid", parseHistoryFilters({}), now, "Africa/Cairo")).toBeNull();
    expect(db.sessionStudent.findFirst).not.toHaveBeenCalled();
  });

  describe("for a student the teacher taught", () => {
    beforeEach(() => {
      db.sessionStudent.findFirst.mockResolvedValue({ student: { id: STUDENT, user: { displayName: "Adam Adi" } } } as never);
      db.session.count.mockResolvedValue(45);
    });

    test("upcoming: not yet ended, soonest first, page 1", async () => {
      const result = await getTeacherStudentHistory(teacher, STUDENT, parseHistoryFilters({}), now, "Africa/Cairo");
      expect(result).toMatchObject({ student: { id: STUDENT, name: "Adam Adi" }, total: 45, page: 1, pageCount: 3 });
      const args = db.session.findMany.mock.calls[0][0]!;
      expect(args.where).toEqual({ ...scope, students: { some: { studentId: STUDENT } }, scheduledEnd: { gt: now } });
      expect(args.orderBy).toEqual({ scheduledStart: "asc" });
      expect(args.skip).toBe(0);
      expect(args.take).toBe(HISTORY_PAGE_SIZE);
      // Only this student's roster row is loaded — never another student's.
      expect(JSON.stringify(args.include)).toContain(`"where":{"studentId":"${STUDENT}"}`);
    });

    test("previous: ended, most recent first, with status and paging", async () => {
      await getTeacherStudentHistory(teacher, STUDENT, parseHistoryFilters({ when: "previous", status: "COMPLETED", page: "2" }), now, "Africa/Cairo");
      const args = db.session.findMany.mock.calls[0][0]!;
      expect(args.where).toEqual({ ...scope, students: { some: { studentId: STUDENT } }, scheduledEnd: { lte: now }, status: "COMPLETED" });
      expect(args.orderBy).toEqual({ scheduledStart: "desc" });
      expect(args.skip).toBe(HISTORY_PAGE_SIZE);
    });

    test("a date shows that local day, whatever the tab", async () => {
      await getTeacherStudentHistory(teacher, STUDENT, parseHistoryFilters({ when: "previous", date: "2026-12-10" }), now, "Africa/Cairo");
      const args = db.session.findMany.mock.calls[0][0]!;
      expect(args.where).toEqual({
        ...scope, students: { some: { studentId: STUDENT } },
        scheduledStart: { gte: new Date("2026-12-09T22:00:00Z"), lt: new Date("2026-12-10T22:00:00Z") },
      });
      expect(args.orderBy).toEqual({ scheduledStart: "asc" });
    });

    test("a page past the end is clamped to the last page", async () => {
      const result = await getTeacherStudentHistory(teacher, STUDENT, parseHistoryFilters({ page: "9" }), now, "Africa/Cairo");
      expect(result?.page).toBe(3);
      expect(db.session.findMany.mock.calls[0][0]!.skip).toBe(2 * HISTORY_PAGE_SIZE);
    });
  });
});
