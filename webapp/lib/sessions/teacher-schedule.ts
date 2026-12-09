import "server-only";

import type { Prisma, SessionStatus } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import { wallClockInputToUtc } from "../schedules/recurrence";

/**
 * Teacher My Schedule (owner, 2026-12-09): Today and Tomorrow by default, compact Date/Student filters,
 * and a student-specific session history. Display only — no attendance, payroll, credit, expiry or
 * rescheduling rule lives here. Every query is scoped to the signed-in teacher inside their academy.
 */
export const HISTORY_PAGE_SIZE = 20;
const STATUSES: SessionStatus[] = ["SCHEDULED", "COMPLETED", "MISSED", "CANCELLED"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Params = Record<string, string | string[] | undefined>;
type Teacher = { id: string; academyId: string };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/** A real calendar date in YYYY-MM-DD form, or null. */
function validYmd(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}

export type ScheduleFilters = { date: string | null; studentId: string | null };

export function parseScheduleFilters(params: Params): ScheduleFilters {
  const student = one(params.student);
  return { date: validYmd(one(params.date)), studentId: student && UUID.test(student) ? student : null };
}

export type HistoryFilters = { when: "upcoming" | "previous"; date: string | null; status: SessionStatus | null; page: number };

export function parseHistoryFilters(params: Params): HistoryFilters {
  const status = one(params.status);
  const page = Number.parseInt(one(params.page) ?? "", 10);
  return {
    when: one(params.when) === "previous" ? "previous" : "upcoming",
    date: validYmd(one(params.date)),
    status: STATUSES.includes(status as SessionStatus) ? (status as SessionStatus) : null,
    page: Number.isFinite(page) && page >= 1 ? page : 1,
  };
}

/** The viewer's local calendar day (YYYY-MM-DD). */
export function localYmd(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(instant);
}

export function nextYmd(ymd: string): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** A local day as its UTC [start, end) range (DST-safe through the shared wall-clock helper). */
export function localDayRange(ymd: string, timeZone: string): { start: Date; end: Date } {
  return { start: wallClockInputToUtc(`${ymd}T00:00`, timeZone), end: wallClockInputToUtc(`${nextYmd(ymd)}T00:00`, timeZone) };
}

/** Trial when this student's roster row is a trial booking; makeup when the session replaces another. */
export function sessionKind(
  session: { replacementForSessionId: string | null; students: { student: { id: string }; trialSession: { id: string } | null }[] },
  studentId: string,
): "TRIAL" | "MAKEUP" | "REGULAR" {
  if (session.students.some((row) => row.student.id === studentId && row.trialSession)) return "TRIAL";
  return session.replacementForSessionId ? "MAKEUP" : "REGULAR";
}

const teacherScope = (teacher: Teacher) => ({ academyId: teacher.academyId, teacher: { userId: teacher.id } });

/** Roster rows: every student, or (history page) only the one student — never another student's row. */
const sessionInclude = (studentId?: string) =>
  ({
    subject: { select: { nameEn: true, nameAr: true } },
    students: {
      ...(studentId ? { where: { studentId } } : {}),
      select: {
        student: { select: { id: true, user: { select: { displayName: true } } } },
        trialSession: { select: { id: true } },
      },
    },
  }) satisfies Prisma.SessionInclude;

export type ScheduleSession = Prisma.SessionGetPayload<{ include: ReturnType<typeof sessionInclude> }>;

export function getTeacherScheduleSessions(teacher: Teacher, range: { start: Date; end: Date }, studentId: string | null) {
  return prisma.session.findMany({
    where: {
      ...teacherScope(teacher),
      scheduledStart: { gte: range.start, lt: range.end },
      ...(studentId ? { students: { some: { studentId } } } : {}),
    },
    orderBy: { scheduledStart: "asc" },
    take: 200,
    include: sessionInclude(),
  });
}

/** The Student filter's options: only students this teacher has had sessions with. */
export async function getTeacherScheduleStudents(teacher: Teacher) {
  const rows = await prisma.sessionStudent.findMany({
    where: { session: teacherScope(teacher) },
    distinct: ["studentId"],
    select: { student: { select: { id: true, user: { select: { displayName: true } } } } },
  });
  return rows
    .map(({ student }) => ({ id: student.id, name: student.user.displayName }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * A student's sessions with this teacher. Null (→ 404) unless the student shares at least one session with
 * the teacher in this academy, so another student's name or sessions can never be reached by id.
 */
export async function getTeacherStudentHistory(teacher: Teacher, studentId: string, filters: HistoryFilters, now: Date, timeZone: string) {
  if (!UUID.test(studentId)) return null;
  const link = await prisma.sessionStudent.findFirst({
    where: { studentId, session: teacherScope(teacher) },
    select: { student: { select: { id: true, user: { select: { displayName: true } } } } },
  });
  if (!link) return null;

  const range = filters.date ? localDayRange(filters.date, timeZone) : null;
  const where: Prisma.SessionWhereInput = {
    ...teacherScope(teacher),
    students: { some: { studentId } },
    ...(range
      ? { scheduledStart: { gte: range.start, lt: range.end } }
      : filters.when === "upcoming" ? { scheduledEnd: { gt: now } } : { scheduledEnd: { lte: now } }),
    ...(filters.status ? { status: filters.status } : {}),
  };
  const total = await prisma.session.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const page = Math.min(filters.page, pageCount);
  const sessions = await prisma.session.findMany({
    where,
    orderBy: { scheduledStart: range || filters.when === "upcoming" ? "asc" : "desc" },
    skip: (page - 1) * HISTORY_PAGE_SIZE,
    take: HISTORY_PAGE_SIZE,
    include: sessionInclude(studentId),
  });
  return { student: { id: link.student.id, name: link.student.user.displayName }, sessions, total, page, pageCount };
}
