import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { recordReportEvent } from "../../../../../lib/reports/history";
import { REOPENING_DAYS } from "../../../../../lib/reports/reopening";
import { isUuidParam, requireSameOrigin } from "../../../../../lib/request";
import { recordSessionEvent } from "../../../../../lib/sessions/events";

/**
 * Batch 5 B5-07 (owner Q6): Admin or Supervisor reopens an APPROVED session report for correction for 7 days,
 * with a reason (REOPEN), or closes an open reopening without a correction (CLOSE), which returns it to
 * APPROVED. Reopening never touches money: the report keeps its settlement, and its re-approval never
 * settles again (review route). History: report_events + session_events, in the same transaction.
 */
const bodySchema = z.object({
  action: z.enum(["REOPEN", "CLOSE"]),
  reason: z.string().trim().min(5).max(1000),
});

const DAY_MS = 24 * 60 * 60 * 1000;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Report not found." } }, { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "An action and a reason of 5–1000 characters are required." } }, { status: 400 });
  const { action, reason } = parsed.data;
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const report = await tx.report.findFirst({
      where: { id, academyId: user.academyId, reportType: "SESSION_COMPLETION_REPORT" },
      select: { id: true, sessionId: true, studentId: true, status: true, teacher: { select: { userId: true } } },
    });
    if (!report) return { status: 404 as const, code: "NOT_FOUND", message: "Report not found." };
    const actor = { userId: user.id, role: user.role };
    if (action === "REOPEN") {
      const deadline = new Date(now.getTime() + REOPENING_DAYS * DAY_MS);
      // Conditional on an approved status: two concurrent reopenings apply once.
      const claimed = await tx.report.updateMany({
        where: { id, status: { in: ["APPROVED", "ARCHIVED"] } },
        data: { status: "REOPENED", reopenedAt: now, reopenedById: user.id, reopenReason: reason, reopenDeadline: deadline },
      });
      if (claimed.count !== 1) return { status: 409 as const, code: "NOT_REOPENABLE", message: "Only an approved report can be reopened." };
      await recordReportEvent(tx, { academyId: user.academyId, target: { reportId: id }, eventType: "REOPENED", actor, reason });
      await recordSessionEvent(tx, {
        academyId: user.academyId,
        sessionId: report.sessionId,
        eventType: "REPORT_REOPENED",
        actor,
        after: { reportStatus: "REOPENED", reportDeadline: deadline.toISOString() },
        reason,
        refs: { reportId: id, studentId: report.studentId },
      });
      await tx.notificationJob.createMany({
        data: [{
          academyId: user.academyId,
          sessionId: report.sessionId,
          recipientUserId: report.teacher.userId,
          kind: "REPORT_REOPENED_FOR_CORRECTION",
          dedupKey: `REPORT_REOPENED_FOR_CORRECTION:${id}:${now.getTime()}`,
          scheduledFor: now,
        }],
        skipDuplicates: true,
      });
      return { status: 200 as const, data: { id, status: "REOPENED", deadline } };
    }
    const closed = await tx.report.updateMany({ where: { id, status: "REOPENED" }, data: { status: "APPROVED" } });
    if (closed.count !== 1) return { status: 409 as const, code: "NOT_REOPENED", message: "This report is not reopened." };
    await recordReportEvent(tx, { academyId: user.academyId, target: { reportId: id }, eventType: "REOPEN_CLOSED", actor, reason });
    await recordSessionEvent(tx, {
      academyId: user.academyId,
      sessionId: report.sessionId,
      eventType: "REPORT_APPROVED",
      actor,
      after: { reportStatus: "APPROVED" },
      reason,
      refs: { reportId: id, studentId: report.studentId },
    });
    return { status: 200 as const, data: { id, status: "APPROVED", deadline: null } };
  });
  if (result.status !== 200) return NextResponse.json({ error: { code: result.code, message: result.message } }, { status: result.status });
  return NextResponse.json({ data: result.data });
}
