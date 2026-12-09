import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { recordReportEvent } from "../../../../../lib/reports/history";
import { enqueueReportDecisionNotifications } from "../../../../../lib/reports/notifications";
import { recordSessionEvent } from "../../../../../lib/sessions/events";
import { reportRowSelect } from "../../../../../lib/reports/selects";
import { isSession1ReportsReady } from "../../../../../lib/reports/session1-ready";
import { settleApprovedReport } from "../../../../../lib/reports/settlement-seam";
import { SettlementError } from "../../../../../lib/payroll/rates";
import { reportReviewSchema } from "../../../../../lib/validation/management";
import { requireSameOrigin } from "../../../../../lib/request";
import { completeTrialOccurrence } from "../../../../../lib/trials/settlement";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const parsed = reportReviewSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid review decision.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  const { id } = await params;
  if (!z.guid().safeParse(id).success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid report identifier." } }, { status: 400 });
  }
  const report = await prisma.report.findFirst({ where: { id, academyId: user.academyId }, select: { id: true, academyId: true, status: true, attendanceOutcome: true, studentId: true, sessionId: true, teacherId: true } });
  if (!report) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Report not found." } }, { status: 404 });
  if (report.status !== "SUBMITTED") {
    // Repeating the same decision is a clean no-op, not an error (Phase 5 review F-04):
    // a second click, a retry, or a parallel reviewer gets "already handled".
    const sameDecision =
      (parsed.data.action === "APPROVE" && report.status === "APPROVED") ||
      (parsed.data.action === "REJECT" && report.status === "REJECTED");
    if (sameDecision) {
      const full = await prisma.report.findUniqueOrThrow({ where: { id }, select: await reportRowSelect() });
      return NextResponse.json({ data: full, alreadyHandled: true });
    }
    return NextResponse.json({ error: { code: "CONFLICT", message: "Only submitted reports can be reviewed." } }, { status: 409 });
  }
  if (parsed.data.action === "REJECT") {
    const rejectedAt = new Date();
    // Conditional update: exactly one reviewer wins a concurrent review; the loser
    // re-reads and reports "already handled" or a clean conflict. The rejection
    // counter (Session 1, PROPOSAL — CONTEXT §6/§7) increments on each rejection;
    // it is informational for Admin/Supervisor only — never an automatic red mark
    // or penalty. It is written only once the Session 1 migration is applied.
    const session1Ready = await isSession1ReportsReady();
    // Batch 5 B5-21 / B5-01: the rejection and its history commit together.
    const claimed = await prisma.$transaction(async (tx) => {
      const result = await tx.report.updateMany({
        where: { id, status: "SUBMITTED" },
        data: {
          status: "REJECTED",
          rejectionReason: parsed.data.rejectionReason,
          rejectedById: user.id,
          rejectedAt,
          ...(session1Ready ? { rejectionCount: { increment: 1 } } : {}),
        },
      });
      if (result.count === 1) {
        const actor = { userId: user.id, role: user.role };
        await recordReportEvent(tx, { academyId: report.academyId, target: { reportId: id }, eventType: "REJECTED", actor, reason: parsed.data.rejectionReason });
        await recordSessionEvent(tx, {
          academyId: report.academyId,
          sessionId: report.sessionId,
          eventType: "REPORT_REJECTED",
          actor,
          after: { reportStatus: "REJECTED" },
          reason: parsed.data.rejectionReason ?? undefined,
          refs: { reportId: id, studentId: report.studentId },
        });
      }
      return result;
    });
    if (claimed.count === 1) {
      // Rejection notice to the teacher (Batch D) — after commit, never rolls back.
      try {
        await enqueueReportDecisionNotifications({ reportId: id, action: "REJECT", rejectedAt });
      } catch {
        // Notification bookkeeping must never fail the review decision.
      }
      const updated = await prisma.report.findUniqueOrThrow({ where: { id }, select: await reportRowSelect() });
      return NextResponse.json({ data: updated });
    }
    const current = await prisma.report.findUniqueOrThrow({ where: { id }, select: await reportRowSelect() });
    if (current.status === "REJECTED") return NextResponse.json({ data: current, alreadyHandled: true });
    return NextResponse.json({ error: { code: "CONFLICT", message: "Only submitted reports can be reviewed." } }, { status: 409 });
  }
  // APPROVE — one transaction: claim the row conditionally (only one concurrent
  // approval wins), then write attendance from the approved outcome. The settlement
  // seam writes the deduction, the once-per-session teacher credit, and the
  // settled/archived markers in THIS transaction (Phase 6); any failure rolls
  // everything back.
  let updated: Awaited<ReturnType<typeof prisma.report.findUnique>> = null;
  try {
    updated = await prisma.$transaction(async (tx) => {
      // Lock order = the submit path's (session row first, then report rows), so an
      // approval and a concurrent submit/cancel on the same session never deadlock.
      await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${report.sessionId}::uuid FOR SHARE`;
      const claimed = await tx.report.updateMany({
        where: { id, status: "SUBMITTED" },
        data: { status: "APPROVED", approvedById: user.id, approvedAt: new Date() },
      });
      if (claimed.count === 0) return null;
      const actor = { userId: user.id, role: user.role };
      // Batch 5 B5-07 (Q6): a report that was already settled and then reopened is re-approved WITHOUT a second
      // settlement, attendance write or trial completion. Its outcome cannot change on correction, so there
      // is no financial difference to reconcile; attendance changes go through the B5-03 correction path.
      const prior = await tx.report.findUniqueOrThrow({ where: { id }, select: { settledAt: true } });
      if (prior.settledAt) {
        await recordReportEvent(tx, { academyId: report.academyId, target: { reportId: id }, eventType: "RE_APPROVED", actor });
        await recordSessionEvent(tx, {
          academyId: report.academyId,
          sessionId: report.sessionId,
          eventType: "REPORT_APPROVED",
          actor,
          after: { reportStatus: "APPROVED" },
          refs: { reportId: id, studentId: report.studentId },
        });
        return tx.report.findUnique({ where: { id }, select: await reportRowSelect() });
      }
      // S-01 / D36b: a manual resolution's attendance stands — the approval never
      // overwrites it (a disagreeing outcome is flagged to the Admin in the seam).
      const resolved = await tx.attendanceResolution.findUnique({
        where: { sessionId_studentId: { sessionId: report.sessionId, studentId: report.studentId } },
        select: { id: true },
      });
      if (!resolved) {
        await tx.sessionStudent.update({
          where: { sessionId_studentId: { sessionId: report.sessionId, studentId: report.studentId } },
          data: { attendanceStatus: report.attendanceOutcome === "ATTENDED" ? "ATTENDED" : "STUDENT_ABSENT" },
        });
      }
      await settleApprovedReport(tx, {
        id: report.id,
        academyId: report.academyId,
        sessionId: report.sessionId,
        studentId: report.studentId,
        teacherId: report.teacherId,
        attendanceOutcome: report.attendanceOutcome,
      });
      await completeTrialOccurrence(tx, {
        reportId: report.id,
        reviewerId: user.id,
        sessionId: report.sessionId,
        studentId: report.studentId,
        attendanceOutcome: report.attendanceOutcome,
      });
      // Batch 5 B5-21 / B5-01: approval history, plus what the settlement wrote (ids only; the amount stays in
      // `financial`, which no Supervisor view returns).
      await recordReportEvent(tx, { academyId: report.academyId, target: { reportId: id }, eventType: "APPROVED", actor });
      await recordSessionEvent(tx, {
        academyId: report.academyId,
        sessionId: report.sessionId,
        eventType: "REPORT_APPROVED",
        actor,
        after: { reportStatus: "APPROVED", studentAttendance: report.attendanceOutcome },
        refs: { reportId: id, studentId: report.studentId },
      });
      const [deduction, credit] = await Promise.all([
        tx.subscriptionLedger.findFirst({ where: { reportId: id, entryType: "SESSION_DEDUCTION" }, select: { id: true } }),
        tx.payrollLedger.findFirst({ where: { reportId: id, entryType: "SESSION_CREDIT" }, select: { id: true, amountMinor: true, currency: true } }),
      ]);
      if (deduction) {
        await recordSessionEvent(tx, {
          academyId: report.academyId,
          sessionId: report.sessionId,
          eventType: "CREDIT_SETTLED",
          actor,
          refs: { reportId: id, studentId: report.studentId, subscriptionLedgerId: deduction.id, lessonsDelta: -1 },
        });
      }
      if (credit) {
        await recordSessionEvent(tx, {
          academyId: report.academyId,
          sessionId: report.sessionId,
          eventType: "PAYROLL_SETTLED",
          actor,
          refs: { reportId: id, payrollLedgerId: credit.id },
          financial: { amountMinor: credit.amountMinor, currency: credit.currency },
        });
      }
      return tx.report.findUnique({ where: { id }, select: await reportRowSelect() });
    });
  } catch (cause) {
    if (cause instanceof SettlementError) {
      return NextResponse.json({ error: { code: cause.code, message: cause.message } }, { status: cause.status });
    }
    throw cause;
  }
  if (updated) {
    // Nothing is sent on approval (owner, 2026-10-18): the family was notified on
    // SUBMIT; approval concerns teacher pay only. The call stays as a no-op guard.
    try {
      await enqueueReportDecisionNotifications({ reportId: id, action: "APPROVE" });
    } catch {
      // Notification bookkeeping must never fail the review decision.
    }
    return NextResponse.json({ data: updated });
  }
  const current = await prisma.report.findUniqueOrThrow({ where: { id }, select: await reportRowSelect() });
  if (current.status === "APPROVED") return NextResponse.json({ data: current, alreadyHandled: true });
  return NextResponse.json({ error: { code: "CONFLICT", message: "Only submitted reports can be reviewed." } }, { status: 409 });
}
