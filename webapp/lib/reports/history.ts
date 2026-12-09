import type { Prisma } from "../../generated/prisma/client";

/**
 * Report lifecycle and version history (Batch 5 B5-21, owner Q14; B5-07 reopening, Q6). Each submitted content
 * version and each lifecycle step is one append-only row written in the caller's transaction (database
 * triggers reject UPDATE/DELETE/TRUNCATE). Nothing here settles money: re-approval of a reopened report
 * never repeats the original settlement (see the review route). No autosave, no drafts (Q14).
 */
export type ReportEventType =
  | "SUBMITTED"
  | "RESUBMITTED"
  | "CORRECTION_SUBMITTED"
  | "REJECTED"
  | "APPROVED"
  | "RE_APPROVED"
  | "REOPENED"
  | "REOPEN_CLOSED"
  | "MONTHLY_SUBMITTED"
  | "MONTHLY_EDITED";

type Target = { reportId: string } | { monthlyReportId: string };
type Db = Pick<Prisma.TransactionClient, "reportVersion" | "reportEvent">;

const targetWhere = (target: Target) => ("reportId" in target ? { reportId: target.reportId } : { monthlyReportId: target.monthlyReportId });

/** Store the submitted content as the next version; returns its number. */
export async function recordReportVersion(
  db: Db,
  input: { academyId: string; target: Target; authorUserId: string; content: Prisma.InputJsonValue },
): Promise<number> {
  const last = await db.reportVersion.findFirst({ where: targetWhere(input.target), orderBy: { version: "desc" }, select: { version: true } });
  const version = (last?.version ?? 0) + 1;
  await db.reportVersion.create({
    data: { academyId: input.academyId, ...targetWhere(input.target), version, content: input.content, authorUserId: input.authorUserId },
  });
  return version;
}

export async function recordReportEvent(
  db: Db,
  input: { academyId: string; target: Target; eventType: ReportEventType; actor: { userId: string; role: string } | null; reason?: string | null; version?: number | null },
): Promise<void> {
  await db.reportEvent.create({
    data: {
      academyId: input.academyId,
      ...targetWhere(input.target),
      eventType: input.eventType,
      actorUserId: input.actor?.userId ?? null,
      actorRole: input.actor?.role ?? null,
      reason: input.reason?.slice(0, 1000) ?? null,
      version: input.version ?? null,
    },
  });
}

/** The teacher-written content of a session report that a version keeps (never attachments' bytes or money). */
export function sessionReportContent(row: {
  attendanceOutcome: string;
  classRemark: string;
  summary: string;
  homework: string;
  notes: string | null;
  operationalEvents: unknown;
  language?: string | null;
}): Prisma.InputJsonValue {
  return {
    attendanceOutcome: row.attendanceOutcome,
    classRemark: row.classRemark,
    summary: row.summary,
    homework: row.homework,
    notes: row.notes,
    operationalEvents: (row.operationalEvents ?? null) as Prisma.InputJsonValue,
    language: row.language ?? null,
  };
}
