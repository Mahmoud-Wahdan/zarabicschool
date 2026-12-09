import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "../../../../../../../generated/prisma/client";

import { requireApiRole, requireApiRoles } from "../../../../../../../lib/dal";
import { prisma } from "../../../../../../../lib/prisma";
import { getClassRemarks } from "../../../../../../../lib/reports/class-remarks";
import { recordReportEvent, recordReportVersion, sessionReportContent } from "../../../../../../../lib/reports/history";
import { reportSubmissionOpen } from "../../../../../../../lib/reports/reopening";
import { enqueueReportSubmittedNotifications } from "../../../../../../../lib/reports/notifications";
import { reportRowSelect } from "../../../../../../../lib/reports/selects";
import { isSession1ReportsReady } from "../../../../../../../lib/reports/session1-ready";
import { completeSessionIfFullyReported, lockSessionForReport } from "../../../../../../../lib/reports/session-completion";
import { getReportForViewer } from "../../../../../../../lib/reports/visibility";
import { recordSessionEvent } from "../../../../../../../lib/sessions/events";
import { sessionReportSchema } from "../../../../../../../lib/validation/management";
import { sessionIssuesWriteValue } from "../../../../../../../lib/reports/session-issues";

function sessionIssuesStorage(input: Record<string, unknown> | undefined) {
  const value = sessionIssuesWriteValue(input);
  return value === null ? Prisma.DbNull : (value as Prisma.InputJsonValue | undefined);
}
import { requireSameOrigin } from "../../../../../../../lib/request";

const REPORT_NUDGE_KINDS = ["REPORT_REMINDER", "REPORT_REMINDER_FOLLOWUP"] as const;

function isUuid(value: string) {
  return z.guid().safeParse(value).success;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; studentId: string }> },
) {
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  if (error) return error;
  const { id: sessionId, studentId } = await params;
  if (!isUuid(sessionId) || !isUuid(studentId)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid session or student identifier." } },
      { status: 400 },
    );
  }
  // Role-shaped, field-restricted read through the data layer (CONTEXT §9; Phase 5
  // review F-06/F-17). Null for missing OR unauthorized — generic 404, no existence leak.
  const view = await getReportForViewer(
    { userId: user.id, academyId: user.academyId, role: user.role },
    sessionId,
    studentId,
  );
  if (!view) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Report not found." } }, { status: 404 });
  return NextResponse.json({ data: view });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; studentId: string }> },
) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("TEACHER");
  if (error) return error;
  const { id: sessionId, studentId } = await params;
  if (!isUuid(sessionId) || !isUuid(studentId)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid session or student identifier." } },
      { status: 400 },
    );
  }
  const parsed = sessionReportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Please complete the session report.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }
  // The class remark must come from the academy's editable list (CONTEXT §9, Batch A).
  const remarks = await getClassRemarks(user.academyId);
  if (!remarks.includes(parsed.data.classRemark)) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Class remark must be one of the academy's list.", fields: { classRemark: ["Invalid class remark."] } } },
      { status: 400 },
    );
  }
  const sessionStudent = await prisma.sessionStudent.findFirst({
    where: {
      sessionId,
      studentId,
      session: { academyId: user.academyId, teacher: { userId: user.id } },
    },
    select: { id: true, session: { select: { scheduledEnd: true, status: true, missedSource: true } } },
  });
  if (!sessionStudent) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Assigned session student was not found." } }, { status: 404 });
  if (new Date() < sessionStudent.session.scheduledEnd) {
    return NextResponse.json({ error: { code: "SESSION_NOT_FINISHED", message: "The report can be submitted after the scheduled session end." } }, { status: 409 });
  }
  // Batch 5 (Q3): an automatic MISSED is only the system's inference from missing join clicks. A report
  // inside the window reconciles it (audited, in the submit transaction below); any other MISSED or a
  // cancellation means the session did not take place (Phase 5 review F-01).
  const reconcileAutoMissed = sessionStudent.session.status === "MISSED" && sessionStudent.session.missedSource === "AUTO";
  if (sessionStudent.session.status === "CANCELLED" || (sessionStudent.session.status === "MISSED" && !reconcileAutoMissed)) {
    return NextResponse.json({ error: { code: "SESSION_NOT_REPORTABLE", message: "A report can only be submitted for a session that took place." } }, { status: 409 });
  }
  const existing = await prisma.report.findFirst({ where: { sessionId, studentId, reportType: "SESSION_COMPLETION_REPORT" }, select: { id: true, status: true, reopenDeadline: true } });
  if (existing && existing.status === "SUBMITTED") {
    return NextResponse.json({ error: { code: "ALREADY_SUBMITTED", message: "A report has already been submitted for this session and student and is awaiting review." } }, { status: 409 });
  }
  if (existing && (existing.status === "APPROVED" || existing.status === "ARCHIVED")) {
    return NextResponse.json({ error: { code: "REPORT_IMMUTABLE", message: "This report has already been approved and can no longer be changed." } }, { status: 409 });
  }
  // Batch 5 B5-07 (Q6): an approved report reopened by staff can be corrected until its new deadline.
  if (existing?.status === "REOPENED" && (!existing.reopenDeadline || existing.reopenDeadline.getTime() < Date.now())) {
    return NextResponse.json({ error: { code: "REOPEN_EXPIRED", message: "The correction period for this reopened report has ended. Contact the academy." } }, { status: 409 });
  }
  // 7-day submission window (owner 2026-12-06 §4), or a reopening approved by staff (Batch 5 A8).
  // Correcting a REJECTED report stays open so staff review, attendance and payroll can still complete.
  if (!existing && !(await reportSubmissionOpen(prisma, { sessionId, studentId, scheduledEnd: sessionStudent.session.scheduledEnd, now: new Date() }))) {
    return NextResponse.json({ error: { code: "REPORT_WINDOW_CLOSED", message: "Session reports can be submitted up to 7 days after the session. Request a reopening from the report page." } }, { status: 409 });
  }
  // Only evidence/text fields may change on resubmission. A rejected report retains
  // its original attendance outcome.
  // The report language follows the teacher's selector (Session 1, CONTEXT §9); it is
  // written only once the Session 1 migration is applied (self-healing readiness).
  const session1Ready = await isSession1ReportsReady();
  const editableData = {
    classRemark: parsed.data.classRemark,
    summary: parsed.data.summary,
    homework: parsed.data.homework,
    notes: parsed.data.notes || null,
    // Session Issues: normalized; all unchecked clears the stored value (evidence only, never read for money).
    operationalEvents: sessionIssuesStorage(parsed.data.operationalEvents),
    submittedAt: new Date(),
    status: "SUBMITTED" as const,
    ...(session1Ready ? { language: parsed.data.language } : {}),
  };
  const rowSelect = await reportRowSelect();
  const teacherId = existing
    ? null
    : (await prisma.teacher.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } })).id;
  // ONE transaction (owner decision 2026-10-25): the report write and the session's
  // completion commit or roll back together. The session row lock serializes the
  // submits of one session, so two concurrent "last" reports cannot both miss the
  // completion (lib/reports/session-completion.ts). Completion never touches a ledger.
  let report;
  try {
    report = await prisma.$transaction(async (tx) => {
      await lockSessionForReport(tx, sessionId);
      if (reconcileAutoMissed) {
        // Re-read under the lock: only a still-automatic MISSED with no makeup booked is reconciled.
        const locked = await tx.session.findUniqueOrThrow({ where: { id: sessionId }, select: { status: true, missedSource: true, academyId: true } });
        const makeups = await tx.session.count({ where: { replacementForSessionId: sessionId, status: { not: "CANCELLED" } } });
        if (locked.status !== "MISSED" || locked.missedSource !== "AUTO" || makeups > 0) throw new AutoMissedNotReconcilable();
        // E1: an auto-missed Free Trial went to no-show review; it returns to SCHEDULED only while staff have
        // not decided that review yet (a closed or extended entitlement is never reopened here).
        const trials = await tx.trialSession.findMany({
          where: { sessionStudent: { sessionId }, status: "REVIEW_REQUIRED" },
          select: { id: true, entitlementId: true, entitlement: { select: { status: true } } },
        });
        if (trials.some((trial) => trial.entitlement.status !== "REVIEW_REQUIRED")) throw new AutoMissedNotReconcilable();
        for (const trial of trials) {
          await tx.trialSession.update({ where: { id: trial.id }, data: { status: "SCHEDULED" } });
          await tx.trialEntitlement.update({ where: { id: trial.entitlementId }, data: { status: "SCHEDULED" } });
        }
        await tx.session.update({ where: { id: sessionId }, data: { status: "SCHEDULED", missedSource: null } });
        await recordSessionEvent(tx, {
          academyId: locked.academyId,
          sessionId,
          eventType: "MISSED_RECONCILED",
          actor: { userId: user.id, role: user.role },
          before: { status: "MISSED" },
          after: { status: "SCHEDULED" },
          reason: "Teacher report submitted within the report window.",
          refs: { studentId },
        });
      }
      let row;
      if (existing) {
        // Rejection reason, actor and timestamp stay on the row as the audit trail
        // (database-schema.md §17) — resubmission never wipes them (Phase 5 review F-02).
        // Conditional on REJECTED, so a concurrent resubmit cannot edit a SUBMITTED row.
        // A REOPENED report (B5-07) is corrected the same way; its settledAt stays, so re-approval never
        // settles again. The attendance outcome never changes here (corrections go through B5-03).
        const from = existing.status === "REOPENED" ? "REOPENED" : "REJECTED";
        const updated = await tx.report.updateMany({ where: { id: existing.id, status: from }, data: editableData });
        if (updated.count === 0) return null;
        row = await tx.report.findUniqueOrThrow({ where: { id: existing.id }, select: rowSelect });
      } else {
        row = await tx.report.create({
          data: {
            academyId: user.academyId,
            sessionId,
            studentId,
            teacherId: teacherId!,
            reportType: "SESSION_COMPLETION_REPORT",
            attendanceOutcome: parsed.data.attendanceOutcome,
            ...editableData,
          },
          select: rowSelect,
        });
      }
      // Batch 5 B5-21 / B5-01: the submitted content as a new version, its lifecycle event, and the session event.
      const stored = await tx.report.findUniqueOrThrow({
        where: { id: row.id },
        select: { attendanceOutcome: true, classRemark: true, summary: true, homework: true, notes: true, operationalEvents: true, ...(session1Ready ? { language: true } : {}) },
      });
      const version = await recordReportVersion(tx, { academyId: user.academyId, target: { reportId: row.id }, authorUserId: user.id, content: sessionReportContent(stored) });
      const eventType = !existing ? "SUBMITTED" : existing.status === "REOPENED" ? "CORRECTION_SUBMITTED" : "RESUBMITTED";
      await recordReportEvent(tx, { academyId: user.academyId, target: { reportId: row.id }, eventType, actor: { userId: user.id, role: user.role }, version });
      await recordSessionEvent(tx, {
        academyId: user.academyId,
        sessionId,
        eventType: "REPORT_SUBMITTED",
        actor: { userId: user.id, role: user.role },
        after: { reportStatus: "SUBMITTED", reportVersion: version },
        refs: { reportId: row.id, studentId },
      });
      await completeSessionIfFullyReported(tx, sessionId);
      return row;
    });
  } catch (cause) {
    if (cause instanceof AutoMissedNotReconcilable) {
      return NextResponse.json({ error: { code: "SESSION_NOT_REPORTABLE", message: "This missed session already has a makeup or was changed. Contact the academy." } }, { status: 409 });
    }
    // A concurrent first submission hits the unique (session, student, type) index —
    // report it as "already submitted", not as a server error (Phase 5 review F-11).
    if (cause instanceof Prisma.PrismaClientKnownRequestError && cause.code === "P2002") {
      return NextResponse.json({ error: { code: "ALREADY_SUBMITTED", message: "A report has already been submitted for this session and student." } }, { status: 409 });
    }
    throw cause;
  }
  if (!report) {
    return NextResponse.json({ error: { code: "ALREADY_SUBMITTED", message: "A report has already been submitted for this session and student and is awaiting review." } }, { status: 409 });
  }
  // Cancel the pending late-report nudges once every roster student has a report
  // (Phase 5 review F-07; owner rule: a submitted report stops the reminders).
  // Best effort — the worker sender re-checks before sending, so a failure here
  // never fails an accepted submission.
  try {
    const [rosterCount, reportCount] = await Promise.all([
      prisma.sessionStudent.count({ where: { sessionId } }),
      prisma.report.count({ where: { sessionId, reportType: "SESSION_COMPLETION_REPORT" } }),
    ]);
    if (rosterCount > 0 && reportCount >= rosterCount) {
      await prisma.notificationJob.updateMany({
        where: { sessionId, kind: { in: [...REPORT_NUDGE_KINDS] }, status: "PENDING" },
        data: { status: "CANCELLED" },
      });
    }
  } catch {
    // Nudge bookkeeping must never roll back or fail the report submission.
  }
  // SUBMIT-time visibility/delivery (owner, 2026-10-18 — CONTEXT §6 3b/§9): the
  // guardian and the student are notified the moment the report is submitted,
  // regardless of Admin/Supervisor review. Deduped per report+recipient, so a
  // rejection/correction cycle never re-sends (PROPOSAL). Best effort — never
  // rolls back or fails the accepted submission.
  try {
    await enqueueReportSubmittedNotifications({ reportId: report.id });
  } catch {
    // Notification bookkeeping must never fail the report submission.
  }
  return NextResponse.json({ data: report }, { status: existing ? 200 : 201 });
}

class AutoMissedNotReconcilable extends Error {
  constructor() {
    super("The automatic MISSED status can no longer be reconciled.");
    this.name = "AutoMissedNotReconcilable";
  }
}
