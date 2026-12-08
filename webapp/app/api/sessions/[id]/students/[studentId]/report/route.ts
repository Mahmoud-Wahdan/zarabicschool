import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "../../../../../../../generated/prisma/client";

import { requireApiRole, requireApiRoles } from "../../../../../../../lib/dal";
import { prisma } from "../../../../../../../lib/prisma";
import { getClassRemarks } from "../../../../../../../lib/reports/class-remarks";
import { sessionReportWindowOpen } from "../../../../../../../lib/reports/deadlines";
import { enqueueReportSubmittedNotifications } from "../../../../../../../lib/reports/notifications";
import { reportRowSelect } from "../../../../../../../lib/reports/selects";
import { isSession1ReportsReady } from "../../../../../../../lib/reports/session1-ready";
import { completeSessionIfFullyReported, lockSessionForReport } from "../../../../../../../lib/reports/session-completion";
import { getReportForViewer } from "../../../../../../../lib/reports/visibility";
import { sessionReportSchema } from "../../../../../../../lib/validation/management";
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
    select: { id: true, session: { select: { scheduledEnd: true, status: true } } },
  });
  if (!sessionStudent) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Assigned session student was not found." } }, { status: 404 });
  if (new Date() < sessionStudent.session.scheduledEnd) {
    return NextResponse.json({ error: { code: "SESSION_NOT_FINISHED", message: "The report can be submitted after the scheduled session end." } }, { status: 409 });
  }
  if (sessionStudent.session.status === "CANCELLED" || sessionStudent.session.status === "MISSED") {
    // A session that never took place has nothing to report (Phase 5 review F-01).
    return NextResponse.json({ error: { code: "SESSION_NOT_REPORTABLE", message: "A report can only be submitted for a session that took place." } }, { status: 409 });
  }
  const existing = await prisma.report.findFirst({ where: { sessionId, studentId, reportType: "SESSION_COMPLETION_REPORT" }, select: { id: true, status: true } });
  if (existing && existing.status === "SUBMITTED") {
    return NextResponse.json({ error: { code: "ALREADY_SUBMITTED", message: "A report has already been submitted for this session and student and is awaiting review." } }, { status: 409 });
  }
  if (existing && (existing.status === "APPROVED" || existing.status === "ARCHIVED")) {
    return NextResponse.json({ error: { code: "REPORT_IMMUTABLE", message: "This report has already been approved and can no longer be changed." } }, { status: 409 });
  }
  // 7-day submission window (owner 2026-12-06 §4). Correcting a REJECTED report stays
  // open so staff review, attendance and payroll can still complete.
  if (!existing && !sessionReportWindowOpen(sessionStudent.session.scheduledEnd, new Date())) {
    return NextResponse.json({ error: { code: "REPORT_WINDOW_CLOSED", message: "Session reports can be submitted up to 7 days after the session. Contact the academy." } }, { status: 409 });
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
    operationalEvents: parsed.data.operationalEvents as Prisma.InputJsonValue | undefined,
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
      let row;
      if (existing) {
        // Rejection reason, actor and timestamp stay on the row as the audit trail
        // (database-schema.md §17) — resubmission never wipes them (Phase 5 review F-02).
        // Conditional on REJECTED, so a concurrent resubmit cannot edit a SUBMITTED row.
        const updated = await tx.report.updateMany({ where: { id: existing.id, status: "REJECTED" }, data: editableData });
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
      await completeSessionIfFullyReported(tx, sessionId);
      return row;
    });
  } catch (cause) {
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
