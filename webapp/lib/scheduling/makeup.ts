import "server-only";

import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../prisma";
import { getAcademyTimeZone } from "./academy-timezone";
import { rescheduleWindowEnd, rescheduleWindowLastDay } from "./reschedule-window";

/**
 * Makeup lifecycle (Batch 5 B5-04, owner directive 2026-12-08 evening, DECISIONS A1–A12).
 *
 * A makeup is a session whose `replacement_for_session_id` names the session it replaces. Attempts form a
 * chain; every attempt shares the window of the chain's ROOT (one calendar month from the root's original
 * start, academy time zone), so a makeup or a reschedule never extends it (A5, Q5).
 *
 * Nothing here moves money. A student absence already left the lesson undeducted (the reservation is
 * released on approval); booking the makeup reserves a credit on the makeup, and the makeup's own approved
 * report pays its teacher and deducts once (A1, A2).
 */
const MAX_CHAIN = 25;

type Db = Pick<Prisma.TransactionClient, "session" | "sessionEvent">;

/**
 * The start before the earliest recorded reschedule (B5-01 history), for a session moved before
 * `original_scheduled_start` existed. NULL when there is no such record: nothing is invented (A12).
 */
export async function firstRecordedStart(db: Pick<Prisma.TransactionClient, "sessionEvent">, sessionId: string): Promise<Date | null> {
  const first = await db.sessionEvent.findFirst({
    where: { sessionId, eventType: "RESCHEDULED" },
    orderBy: { createdAt: "asc" },
    select: { before: true },
  });
  const value = (first?.before as { scheduledStart?: unknown } | null)?.scheduledStart;
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? new Date(value) : null;
}

/** The session's original start: stored anchor, else earliest recorded start, else the current start (A12). */
export async function originalStartOf(
  db: Pick<Prisma.TransactionClient, "sessionEvent">,
  session: { id: string; scheduledStart: Date; originalScheduledStart: Date | null },
): Promise<Date> {
  return session.originalScheduledStart ?? (await firstRecordedStart(db, session.id)) ?? session.scheduledStart;
}

/** The first session of a makeup chain (the session itself when it replaces nothing). */
export async function makeupChainRoot(db: Db, sessionId: string) {
  let current = await db.session.findUniqueOrThrow({
    where: { id: sessionId },
    select: { id: true, scheduledStart: true, originalScheduledStart: true, replacementForSessionId: true },
  });
  for (let hop = 0; current.replacementForSessionId && hop < MAX_CHAIN; hop += 1) {
    current = await db.session.findUniqueOrThrow({
      where: { id: current.replacementForSessionId },
      select: { id: true, scheduledStart: true, originalScheduledStart: true, replacementForSessionId: true },
    });
  }
  return current;
}

/**
 * Every session of the chain that starts at `rootId` (root included), walking makeups breadth-first. Used for
 * chain integrity (E2 gap fix): one outstanding attempt per original session and student, no parallel branches.
 */
export async function makeupChainSessions(db: Pick<Prisma.TransactionClient, "session">, rootId: string) {
  const select = { id: true, status: true, replacementForSessionId: true, students: { select: { studentId: true } } } as const;
  const toNode = (row: { id: string; status: string; replacementForSessionId: string | null; students: { studentId: string }[] }) => ({
    id: row.id,
    status: row.status,
    replacementForSessionId: row.replacementForSessionId,
    studentIds: row.students.map((entry) => entry.studentId),
  });
  const seen = (await db.session.findMany({ where: { id: rootId }, select })).map(toNode);
  let frontier = seen.map((node) => node.id);
  for (let depth = 0; frontier.length && depth < MAX_CHAIN; depth += 1) {
    const children = (await db.session.findMany({ where: { replacementForSessionId: { in: frontier } }, select })).map(toNode);
    seen.push(...children);
    frontier = children.map((node) => node.id);
  }
  return seen;
}

/** Whether the package behind a held entitlement has expired by `at` (E3): its period ended or it is closed. */
export function packageExpiredAt(subscription: { packageType: string; status: string; periodEndsAt: Date | null }, at: Date): boolean {
  if (subscription.status !== "ACTIVE") return true;
  if (subscription.packageType === "PAY_PER_SESSION") return false;
  return subscription.periodEndsAt !== null && subscription.periodEndsAt.getTime() <= at.getTime();
}

export type MakeupWindow ={ rootSessionId: string; originalStart: Date; deadline: Date; lastDay: string; timeZone: string };

/** The makeup/reschedule window shared by every session of the chain that `sessionId` belongs to. */
export async function makeupWindowFor(db: Db & Pick<Prisma.TransactionClient, "academySetting">, academyId: string, sessionId: string): Promise<MakeupWindow> {
  const root = await makeupChainRoot(db, sessionId);
  const originalStart = await originalStartOf(db, root);
  const timeZone = await getAcademyTimeZone(academyId, db);
  return {
    rootSessionId: root.id,
    originalStart,
    deadline: rescheduleWindowEnd(originalStart, timeZone),
    lastDay: rescheduleWindowLastDay(originalStart, timeZone),
    timeZone,
  };
}

export type MakeupFollowUp = {
  sessionId: string;
  studentId: string;
  studentName: string;
  teacherName: string;
  subject: { nameAr: string; nameEn: string };
  scheduledStart: Date;
  reason: "STUDENT_ABSENT" | "TEACHER_ABSENT" | "BOTH_ABSENT" | "MISSED";
  lastDay: string;
  expired: boolean;
};

/** How far back unresolved absences are looked for (the window is one month; this leaves room for overrides). */
export const MAKEUP_LOOKBACK_DAYS = 120;

/**
 * Makeup follow-ups for the Admin/Supervisor queues (A1, A3, A10, R11). One item per (session, student)
 * that still needs a makeup: the session is MISSED (not a trial) or the student was absent, and no
 * makeup for that student is scheduled or held after it. Items past the chain's window are `expired`:
 * nothing is deducted, cancelled or paid automatically. Operational only — no money is loaded.
 */
export async function getMakeupFollowUps(academyId: string, now: Date): Promise<MakeupFollowUp[]> {
  const since = new Date(now.getTime() - MAKEUP_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const sessions = await prisma.session.findMany({
    where: {
      academyId,
      scheduledEnd: { gte: since, lte: now },
      OR: [{ status: "MISSED" }, { students: { some: { attendanceStatus: "STUDENT_ABSENT" } } }],
    },
    orderBy: { scheduledStart: "asc" },
    take: 300,
    select: {
      id: true,
      status: true,
      missedSource: true,
      teacherAttendance: true,
      scheduledStart: true,
      subject: { select: { nameAr: true, nameEn: true } },
      teacher: { select: { user: { select: { displayName: true } } } },
      students: {
        select: {
          studentId: true,
          attendanceStatus: true,
          student: { select: { user: { select: { displayName: true } } } },
          trialSession: { select: { id: true } },
        },
      },
      replacements: {
        where: { status: { not: "CANCELLED" } },
        select: { students: { select: { studentId: true } } },
      },
    },
  });
  const items: MakeupFollowUp[] = [];
  const windows = new Map<string, MakeupWindow>();
  for (const session of sessions) {
    const covered = new Set(session.replacements.flatMap((replacement) => replacement.students.map((entry) => entry.studentId)));
    for (const entry of session.students) {
      if (entry.trialSession) continue; // Free Trials keep their own rebooking flow (B5-11).
      if (covered.has(entry.studentId)) continue;
      if (session.status !== "MISSED" && entry.attendanceStatus !== "STUDENT_ABSENT") continue;
      let window = windows.get(session.id);
      if (!window) {
        window = await makeupWindowFor(prisma, academyId, session.id);
        windows.set(session.id, window);
      }
      items.push({
        sessionId: session.id,
        studentId: entry.studentId,
        studentName: entry.student.user.displayName,
        teacherName: session.teacher.user.displayName,
        subject: session.subject,
        scheduledStart: session.scheduledStart,
        reason:
          session.status !== "MISSED"
            ? "STUDENT_ABSENT"
            : session.missedSource === "TEACHER_ABSENT"
              ? "TEACHER_ABSENT"
              : session.missedSource === "AUTO"
                ? "BOTH_ABSENT"
                : "MISSED",
        lastDay: window.lastDay,
        expired: now.getTime() >= window.deadline.getTime(),
      });
    }
  }
  return items;
}
