import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import DashboardShell from "@/app/_components/dashboard-shell";
import Icon from "@/app/_components/ui/icon";
import EmptyState from "@/app/_components/ui/empty-state";
import StatusBadge from "@/app/_components/ui/status-badge";
import { requireRoles } from "@/lib/dal";
import { getEvaluationsForSession, isEvaluationsReady } from "@/lib/evaluations/service";
import { prisma } from "@/lib/prisma";
import { formatMoney } from "@/lib/payments/format";
import { getClassRemarkOptions } from "@/lib/reports/class-remarks";
import { isSession1ReportsReady } from "@/lib/reports/session1-ready";
import { classRemarkLabel, reportDir, resolveReportLanguage } from "@/lib/reports/report-language";
import { getReportForViewer } from "@/lib/reports/visibility";
import { formatSessionDateTime } from "@/lib/schedules/display";
import { deriveRosterState } from "@/lib/attendance/roster-state";
import AttendanceResolutionForm from "@/app/_components/sessions/attendance-resolution-form";
import SessionHistory from "@/app/_components/sessions/session-history";
import { AttendanceCorrectionForm, MakeupForm, ReopeningDecision, ReportReopenForm, TeacherAttendanceForm } from "@/app/_components/sessions/session-lifecycle-actions";
import { makeupWindowFor } from "@/lib/scheduling/makeup";
import { LIFECYCLE_TONE, studentLifecycleStates } from "@/lib/sessions/lifecycle-state";
import { localeDateTimeFormat } from "../../../../../lib/schedules/display";

export async function generateMetadata() {
  const t = await getTranslations("adminSessionDetail");
  return { title: `${t("title")} | Zarabicschool` };
}

type ReportExtra = {
  studentId: string;
  language: string | null;
  rejectionCount: number;
};

/**
 * Admin/Supervisor session-detail page (owner, 2026-10-18 — CONTEXT §9): a
 * READ-ONLY, side-by-side record of the evidence for ONE session — the teacher's
 * report per student, the student's evaluation, the guardian's evaluation (both
 * arrive with Phase 7; the panel is reserved), recorded attendance, and settlement
 * history. THE SYSTEM RECORDS, THE ADMIN DECIDES: the page never compares reports
 * against evaluations, never flags conflicts, never decides who is right.
 *
 * Money panels (ledger rows, amounts) are ADMIN-only — a Supervisor's data layer
 * omits them entirely (server-side, not just hidden).
 */
export default async function AdminSessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRoles(["ADMIN", "SUPERVISOR"]);
  const { id } = await params;
  const locale = await getLocale();
  const t = await getTranslations("adminSessionDetail");
  const tSessions = await getTranslations("sessions");
  const tResolution = await getTranslations("attendanceResolution");
  const tLifecycle = await getTranslations("sessionLifecycle");
  const session1Ready = await isSession1ReportsReady();

  const session = await prisma.session.findFirst({
    where: { id, academyId: user.academyId },
    select: {
      id: true,
      status: true,
      sessionType: true,
      scheduledStart: true,
      scheduledEnd: true,
      timezone: true,
      durationMinutes: true,
      teacherId: true,
      subjectId: true,
      missedSource: true,
      teacherAttendance: true,
      subject: { select: { nameAr: true, nameEn: true } },
      teacher: { select: { user: { select: { displayName: true } } } },
      students: {
        select: {
          attendanceStatus: true,
          studentId: true,
          student: { select: { user: { select: { displayName: true } } } },
          trialSession: { select: { id: true } },
        },
      },
      replacements: {
        where: { status: { not: "CANCELLED" } },
        select: { id: true, status: true, students: { select: { studentId: true } } },
      },
    },
  });
  if (!session) notFound();

  // Batch 5 (directive 2026-12-08 evening): makeup window, reopening requests, teacher list for makeups.
  // Pay state is loaded for the Admin only; the Supervisor view never carries it.
  const [makeupWindow, reopenings, teacherOptions, credited] = await Promise.all([
    makeupWindowFor(prisma, user.academyId, session.id),
    prisma.sessionReportReopening.findMany({
      where: { sessionId: session.id, academyId: user.academyId, OR: [{ status: "PENDING" }, { status: "APPROVED", deadline: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" },
      select: { id: true, studentId: true, status: true, reason: true, createdAt: true, deadline: true },
    }),
    prisma.teacher.findMany({
      where: { user: { academyId: user.academyId, isActive: true } },
      orderBy: { user: { displayName: "asc" } },
      select: { id: true, user: { select: { displayName: true } } },
    }),
    user.role === "ADMIN" ? prisma.payrollLedger.count({ where: { sessionId: session.id, entryType: "SESSION_CREDIT" } }).then((count) => count > 0) : Promise.resolve(null),
  ]);
  const teachers = teacherOptions.map((teacher) => ({ id: teacher.id, displayName: teacher.user.displayName }));
  const makeupFor = (studentId: string) => {
    const found = session.replacements.find((replacement) => replacement.students.some((entry) => entry.studentId === studentId));
    return found ? (found.status === "SCHEDULED" ? "SCHEDULED" : "HELD") : null;
  };
  const windowDay = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${makeupWindow.lastDay}T00:00:00Z`));
  const sessionEnded = session.scheduledEnd.getTime() <= new Date().getTime();
  const hasTrial = session.students.some((entry) => entry.trialSession);

  const classRemarkOptions = await getClassRemarkOptions(user.academyId);
  const viewer = { userId: user.id, academyId: user.academyId, role: user.role } as const;

  const reportExtras: ReportExtra[] = session1Ready
    ? await prisma.report.findMany({
        where: { sessionId: session.id, reportType: "SESSION_COMPLETION_REPORT" },
        select: { studentId: true, language: true, rejectionCount: true },
      })
    : [];
  const extrasByStudent = new Map<string, ReportExtra>(reportExtras.map((row: ReportExtra) => [row.studentId, row]));

  // S-01 (D2, D36d): manual resolutions + report statuses → the derived per-student
  // state ("ended — report pending" / "resolved manually — report pending").
  const [resolutions, reportStatuses] = await Promise.all([
    prisma.attendanceResolution.findMany({
      where: { sessionId: session.id, academyId: user.academyId },
      select: { studentId: true, outcome: true, reason: true, resolvedByRole: true, createdAt: true, resolvedBy: { select: { displayName: true } } },
    }),
    prisma.report.findMany({
      where: { sessionId: session.id, reportType: "SESSION_COMPLETION_REPORT" },
      select: { id: true, studentId: true, status: true },
    }),
  ]);
  const reportIdByStudent = new Map(reportStatuses.map((row) => [row.studentId, row.id]));
  const resolutionByStudent = new Map(resolutions.map((row) => [row.studentId, row]));
  const reportStatusByStudent = new Map(reportStatuses.map((row) => [row.studentId, row.status as string]));
  const now = new Date();

  const roster = await Promise.all(
    session.students.map(async (entry: (typeof session.students)[number]) => ({
      ...entry,
      view: await getReportForViewer(viewer, session.id, entry.studentId),
      resolution: resolutionByStudent.get(entry.studentId) ?? null,
      makeup: makeupFor(entry.studentId),
      reopening: reopenings.find((row) => row.studentId === entry.studentId) ?? null,
      lifecycle: studentLifecycleStates({
        session: { status: session.status, missedSource: session.missedSource, scheduledEnd: session.scheduledEnd },
        attendance: entry.attendanceStatus,
        reportStatus: reportStatusByStudent.get(entry.studentId) ?? null,
        reopening: (() => {
          const row = reopenings.find((item) => item.studentId === entry.studentId);
          return row ? (row.status === "PENDING" ? "PENDING" : "APPROVED_OPEN") : null;
        })(),
        makeup: makeupFor(entry.studentId),
        makeupWindowExpired: now.getTime() >= makeupWindow.deadline.getTime(),
        isTrial: Boolean(entry.trialSession),
        ...(credited !== null ? { pay: { credited } } : {}),
        now,
      }),
      state: deriveRosterState({
        sessionStatus: session.status,
        scheduledEnd: session.scheduledEnd,
        now,
        reportStatus: reportStatusByStudent.get(entry.studentId) ?? null,
        resolutionOutcome: resolutionByStudent.get(entry.studentId)?.outcome ?? null,
      }),
    })),
  );

  // Session evaluations (Session 3, Slice B — owner decision 2026-10-24): the
  // STUDENT and GUARDIAN ratings of the session/teacher, shown READ-ONLY side by
  // side with the teacher's report. Admin AND Supervisor see them (the owner's
  // newest decision — they relay to the teacher manually with their own text);
  // THE TEACHER NEVER SEES THEM, in any form. The system never compares reports
  // against evaluations, never flags conflicts, never decides who is right.
  const evaluations = (await isEvaluationsReady()) ? await getEvaluationsForSession(session.id) : [];

  // Settlement history (ADMIN only — the Supervisor data layer omits money entirely).
  const settlement =
    user.role === "ADMIN"
      ? {
          payroll: await prisma.payrollLedger.findMany({
            where: { sessionId: session.id },
            orderBy: { createdAt: "asc" },
            select: { entryType: true, amountMinor: true, currency: true, minutesCredited: true, hourlyRateSnapshotMinor: true, createdAt: true },
          }),
          deductions: await prisma.subscriptionLedger.findMany({
            where: { sessionId: session.id },
            orderBy: { createdAt: "asc" },
            select: { entryType: true, sessionsDelta: true, createdAt: true },
          }),
        }
      : null;

  const subjectName = locale === "en" ? session.subject.nameEn : session.subject.nameAr;

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
          <p className="mt-1 text-body-sm text-on-surface-variant">
            {subjectName} · {session.teacher.user.displayName} ·{" "}
            {formatSessionDateTime(session.scheduledStart, user.timezone, locale)} —{" "}
            {formatSessionDateTime(session.scheduledEnd, user.timezone, locale)} ({user.timezone})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge tone={session.status === "COMPLETED" ? "success" : session.status === "CANCELLED" || session.status === "MISSED" ? "danger" : "pending"}>
            {tSessions(`statuses.${session.status}`)}
          </StatusBadge>
          <StatusBadge tone="info">{tSessions(`types.${session.sessionType}`)}</StatusBadge>
          {session.teacherAttendance ? (
            <StatusBadge tone={session.teacherAttendance === "PRESENT" ? "success" : "danger"} icon={session.teacherAttendance === "PRESENT" ? "check" : "close"}>
              {tLifecycle(`teacher.status.${session.teacherAttendance}`)}
            </StatusBadge>
          ) : null}
        </div>
      </div>

      {/* Batch 5: the reschedule/makeup window of this session's chain, and the teacher attendance control. */}
      <section className="mt-3 flex flex-col gap-2 rounded-lg border border-outline-variant px-4 py-3" aria-label={tLifecycle("sessionControls")}>
        <p className="text-body-sm text-on-surface-variant">
          {tLifecycle("windowLine", { date: windowDay, timeZone: makeupWindow.timeZone })}
        </p>
        {sessionEnded && session.status !== "CANCELLED" && !hasTrial ? (
          <TeacherAttendanceForm sessionId={session.id} current={session.teacherAttendance} locale={locale} />
        ) : null}
      </section>

      <p className="mt-3 rounded-lg bg-surface-container-low px-4 py-2.5 text-body-sm text-on-surface-variant">
        {t("recordingPrinciple")}
      </p>

      <section className="mt-6 flex flex-col gap-4">
        <h2 className="text-title-md font-bold text-primary">{t("perStudentTitle")}</h2>
        {roster.length === 0 ? (
          <EmptyState icon="person_off" title={t("noStudents")} />
        ) : (
          roster.map((entry) => {
            const extra = extrasByStudent.get(entry.studentId);
            const language = resolveReportLanguage(extra?.language);
            return (
              <article key={entry.studentId} className="z-card flex flex-col gap-3 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-on-primary">
                      {entry.student.user.displayName.trim().slice(0, 1).toUpperCase() || "?"}
                    </span>
                    <p className="text-title-md font-bold text-primary">{entry.student.user.displayName}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {entry.lifecycle.map((state) => (
                      <StatusBadge key={state} tone={LIFECYCLE_TONE[state]}>{tLifecycle(`state.${state}`)}</StatusBadge>
                    ))}
                    {extra && extra.rejectionCount > 0 ? (
                      <span className="rounded bg-surface-container-high px-2 py-0.5 text-label-sm font-semibold text-primary">
                        {t("rejectionsChip", { count: extra.rejectionCount })}
                      </span>
                    ) : null}
                    {entry.state === "ENDED_REPORT_PENDING" || entry.state === "RESOLVED_REPORT_PENDING" ? (
                      <StatusBadge tone={entry.state === "RESOLVED_REPORT_PENDING" ? "info" : "pending"}>{tResolution(`state.${entry.state}`)}</StatusBadge>
                    ) : null}
                  </div>
                </div>

                {entry.resolution ? (
                  <p className="rounded-lg bg-surface-container-low px-3 py-2 text-body-sm text-on-surface-variant">
                    {tResolution("resolvedBy", {
                      name: entry.resolution.resolvedBy.displayName,
                      role: entry.resolution.resolvedByRole,
                      time: formatSessionDateTime(entry.resolution.createdAt, user.timezone, locale),
                      reason: entry.resolution.reason,
                    })}
                  </p>
                ) : entry.state === "ENDED_REPORT_PENDING" || entry.state === "REPORT_REJECTED" ? (
                  <AttendanceResolutionForm sessionId={session.id} studentId={entry.studentId} />
                ) : null}

                {entry.reopening ? (
                  <div className="flex flex-col gap-2 rounded-lg bg-surface-container-low px-3 py-2">
                    <p className="text-body-sm text-on-surface">
                      {entry.reopening.status === "PENDING"
                        ? tLifecycle("reopening.pendingLine", { reason: entry.reopening.reason })
                        : tLifecycle("reopening.openLine", { date: formatSessionDateTime(entry.reopening.deadline!, user.timezone, locale) })}
                    </p>
                    {entry.reopening.status === "PENDING" ? <ReopeningDecision reopeningId={entry.reopening.id} locale={locale} /> : null}
                  </div>
                ) : null}

                {/* Batch 5 actions, each shown only where its rules allow it (the server re-checks). */}
                {reportIdByStudent.get(entry.studentId) && ["APPROVED", "ARCHIVED", "REOPENED"].includes(reportStatusByStudent.get(entry.studentId) ?? "") ? (
                  <ReportReopenForm
                    reportId={reportIdByStudent.get(entry.studentId)!}
                    mode={reportStatusByStudent.get(entry.studentId) === "REOPENED" ? "CLOSE" : "REOPEN"}
                    locale={locale}
                  />
                ) : null}
                {!entry.trialSession && session.status !== "CANCELLED" && session.status !== "MISSED" && entry.makeup === null &&
                (entry.attendanceStatus === "ATTENDED" || entry.attendanceStatus === "STUDENT_ABSENT") &&
                (entry.resolution || reportStatusByStudent.get(entry.studentId) === "APPROVED" || reportStatusByStudent.get(entry.studentId) === "ARCHIVED") ? (
                  <AttendanceCorrectionForm sessionId={session.id} studentId={entry.studentId} current={entry.attendanceStatus} locale={locale} />
                ) : null}
                {!entry.trialSession && sessionEnded && entry.makeup === null &&
                (session.status === "MISSED" || session.status === "CANCELLED" || entry.attendanceStatus === "STUDENT_ABSENT") ? (
                  <MakeupForm
                    sessionId={session.id}
                    studentId={entry.studentId}
                    subjectId={session.subjectId}
                    sessionType={session.sessionType}
                    teacherId={session.teacherId}
                    teachers={teachers}
                    durationMinutes={session.durationMinutes}
                    viewerTimezone={user.timezone}
                    sessionTimezone={session.timezone}
                    windowLastDay={makeupWindow.lastDay}
                    academyTimeZone={makeupWindow.timeZone}
                    isAdmin={user.role === "ADMIN"}
                    locale={locale}
                  />
                ) : null}

                {entry.view ? (
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {/* The teacher's report — content in the language it was written (CONTEXT §9). */}
                    <div className="flex flex-col gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
                      <p className="text-label-md font-bold text-primary">{t("teacherReportPanel")}</p>
                      <div className="flex flex-col gap-2" dir={reportDir(language)} lang={language}>
                        {entry.view.classRemark ? (
                          <p className="text-body-sm text-on-surface">
                            <strong>{t("remark")}:</strong>{" "}
                            {classRemarkLabel(classRemarkOptions, entry.view.classRemark, language)}
                          </p>
                        ) : null}
                        {entry.view.summary ? <p className="text-body-sm text-on-surface"><strong>{t("summary")}:</strong> {entry.view.summary}</p> : null}
                        {entry.view.homework ? <p className="text-body-sm text-on-surface"><strong>{t("homework")}:</strong> {entry.view.homework}</p> : null}
                        {entry.view.notes ? <p className="text-body-sm text-on-surface"><strong>{t("notes")}:</strong> {entry.view.notes}</p> : null}
                        {entry.view.attachments.length > 0 ? (
                          <p className="text-label-sm text-on-surface-variant">{t("attachmentsCount", { count: entry.view.attachments.length })}</p>
                        ) : null}
                        <p className="text-label-sm text-on-surface-variant">
                          <Icon name="translate" size={14} className="inline align-middle" /> {t("languageChip")}: {language}
                        </p>
                      </div>
                    </div>

                    {/* Evaluations (Session 3): the STUDENT and GUARDIAN ratings + comments,
                        read-only. Visible to Admin AND Supervisor (owner, 2026-10-24); the
                        teacher never sees them (no route, payload, page or notification).
                        THE SYSTEM RECORDS, THE ADMIN DECIDES — never auto-compared. */}
                    {user.role === "ADMIN" || user.role === "SUPERVISOR" ? (
                      <div className="flex flex-col gap-2 rounded-lg border border-outline-variant bg-surface-container-low p-3">
                        <p className="text-label-md font-bold text-primary">{t("evaluationsPanel")}</p>
                        {evaluations.length === 0 ? (
                          <p className="text-body-sm text-on-surface-variant">{t("evaluationsPending")}</p>
                        ) : (
                          evaluations.map((evaluation) => (
                            <div key={evaluation.id} className="rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-label-md font-semibold text-primary">
                                  {evaluation.authorType === "STUDENT" ? t("evaluationAuthorStudent") : t("evaluationAuthorGuardian")}
                                </span>
                                <span className="text-body-sm text-[var(--gold)]" aria-label={t("evaluationRatingOf", { rating: evaluation.rating })}>
                                  {"★".repeat(evaluation.rating)}
                                  {"☆".repeat(5 - evaluation.rating)}
                                </span>
                              </div>
                              {evaluation.comment ? (
                                <p className="mt-1 text-body-sm text-on-surface" dir="auto">{evaluation.comment}</p>
                              ) : null}
                              <p className="mt-1 text-label-sm text-on-surface-variant">
                                {localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone, dateStyle: "medium", timeStyle: "short" }).format(evaluation.createdAt)}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="rounded-lg bg-surface-container-low px-3 py-2 text-body-sm text-on-surface-variant">{t("reportMissing")}</p>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Batch 5 B5-20 / B5-21: the session's full history, shaped for the viewer's role on the server. */}
      <SessionHistory sessionId={session.id} viewer={{ academyId: user.academyId, role: user.role as "ADMIN" | "SUPERVISOR" }} timeZone={user.timezone} locale={locale} />

      {settlement ? (
        <section className="z-card mt-6 flex flex-col gap-3 rounded-xl p-4">
          <h2 className="text-title-md font-bold text-primary">{t("settlementTitle")}</h2>
          <p className="text-body-sm text-on-surface-variant">{t("settlementHint")}</p>
          {settlement.payroll.length === 0 && settlement.deductions.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">{t("settlementEmpty")}</p>
          ) : (
            <div className="flex flex-col gap-2">
              {settlement.payroll.map((entry, index: number) => (
                <div key={`payroll-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-lowest border border-outline-variant px-3 py-2 text-body-sm">
                  <span className="font-semibold text-primary">{t(`payrollType.${entry.entryType}`)}</span>
                  <span className="text-on-surface">
                    {formatMoney(entry.amountMinor, entry.currency, locale)}
                    {entry.minutesCredited !== null ? ` · ${entry.minutesCredited}m` : ""}
                  </span>
                  <span className="text-label-sm text-on-surface-variant">
                    {localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone, dateStyle: "medium", timeStyle: "short" }).format(entry.createdAt)}
                  </span>
                </div>
              ))}
              {settlement.deductions.map((entry, index: number) => (
                <div key={`deduction-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-container-lowest border border-outline-variant px-3 py-2 text-body-sm">
                  <span className="font-semibold text-primary">{t(`deductionType.${entry.entryType}`)}</span>
                  <span className="text-on-surface">{entry.sessionsDelta > 0 ? `+${entry.sessionsDelta}` : entry.sessionsDelta}</span>
                  <span className="text-label-sm text-on-surface-variant">
                    {localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone, dateStyle: "medium", timeStyle: "short" }).format(entry.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </DashboardShell>
  );
}

