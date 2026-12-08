import "server-only";

import { prisma } from "../prisma";

/**
 * Student home (owner, 2026-10-31): the homework and notes of the latest submitted session
 * report. The next class, package and attendance moved to lib/dashboard/family-overview.ts
 * (owner, 2026-12-06).
 *
 * Submit-time visibility (CONTEXT §9, owner 2026-10-18): homework and notes are the
 * student's from the moment the teacher submits, in every status (REJECTED included).
 */
export async function getStudentLatestHomework(studentId: string) {
  return prisma.report.findFirst({
    where: { studentId, reportType: "SESSION_COMPLETION_REPORT" },
    orderBy: { submittedAt: "desc" },
    select: {
      homework: true,
      notes: true,
      sessionId: true,
      session: { select: { scheduledStart: true, subject: { select: { nameAr: true, nameEn: true } }, teacher: { select: { user: { select: { displayName: true } } } } } },
    },
  });
}
