import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import DashboardShell from "../../../../../_components/dashboard-shell";
import { requireRole } from "../../../../../../lib/dal";
import { prisma } from "../../../../../../lib/prisma";
import { getClassRemarkOptions } from "../../../../../../lib/reports/class-remarks";
import { resolveReportLanguage } from "../../../../../../lib/reports/report-language";
import { isSession1ReportsReady } from "../../../../../../lib/reports/session1-ready";
import { Link } from "../../../../../../i18n/navigation";
import ReportForm from "./report-form";
import { reportSubmissionOpen } from "../../../../../../lib/reports/reopening";
import { ReopeningRequestForm } from "../../../../../_components/sessions/session-lifecycle-actions";
import { formatSessionDateTime, localeDateTimeFormat } from "../../../../../../lib/schedules/display";
import { getTeacherReportsToWrite } from "../../../../../../lib/dashboard/teacher-overview";
import BackLink from "../../../../../_components/ui/back-link";

export default async function TeacherReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ studentId?: string }>;
}) {
  const user = await requireRole("TEACHER");
  const { id } = await params;
  const { studentId } = await searchParams;
  const t = await getTranslations("teacherReport");
  const tTrial = await getTranslations("trial");
  const locale = await getLocale();
  // The report-language selector appears once the Session 1 migration lands
  // (self-healing; before that the form behaves exactly as before).
  const session1Ready = await isSession1ReportsReady();

  const session = await prisma.session.findFirst({
    where: { id, academyId: user.academyId, teacher: { userId: user.id } },
    select: {
      id: true,
      status: true,
      missedSource: true,
      scheduledStart: true,
      scheduledEnd: true,
      durationMinutes: true,
      sessionType: true,
      subject: { select: { nameAr: true, nameEn: true } },
      students: {
        select: {
          studentId: true,
          student: {
            select: {
              user: { select: { displayName: true } },
              ...(session1Ready ? { reportLanguage: true } : {}),
            },
          },
          trialSession: { select: { id: true } },
        },
      },
    },
  });
  if (!session) notFound();

  const subjectName = locale === "en" ? session.subject.nameEn : session.subject.nameAr;
  const ended = new Date() >= session.scheduledEnd;

  // An automatic MISSED (Batch 5 Q3) stays reportable: submitting reconciles it on the server.
  if (session.status === "CANCELLED" || (session.status === "MISSED" && session.missedSource !== "AUTO")) {
    return (
      <DashboardShell role={user.role} userName={user.displayName}>
        <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
        <p className="mt-3 rounded-lg bg-surface-container-low px-4 py-3 text-body-md text-on-surface-variant">
          {t("notReportable")}
        </p>
      </DashboardShell>
    );
  }
  if (!ended) {
    return (
      <DashboardShell role={user.role} userName={user.displayName}>
        <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
        <p className="mt-3 rounded-lg bg-surface-container-low px-4 py-3 text-body-md text-on-surface-variant">
          {t("notFinished", {
            // Rendered in the VIEWER's timezone (Session 3, item B finding): the bare
            // Intl call used the SERVER's local zone, so on a UTC host a Cairo teacher
            // saw a wrong end time. The submit GATE itself (report route:78) compares
            // true UTC instants and was never affected; the rule is unchanged.
            time: localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: user.timezone,
            }).format(session.scheduledEnd),
          })}
        </p>
      </DashboardShell>
    );
  }

  // Group sessions pick a student first (CONTEXT §6); private sessions resolve automatically.
  let activeStudentId = studentId ?? null;
  if (!activeStudentId && session.students.length === 1) {
    activeStudentId = session.students[0].studentId;
  }
  if (!activeStudentId) {
    const reports = await prisma.report.findMany({
      where: { sessionId: session.id, reportType: "SESSION_COMPLETION_REPORT" },
      select: { studentId: true, status: true },
    });
    const statusByStudent = new Map(reports.map((report) => [report.studentId, report.status]));
    return (
      <DashboardShell role={user.role} userName={user.displayName}>
        <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
        <p className="mt-1 text-body-sm text-on-surface-variant">{subjectName}</p>
        <h2 className="mt-5 text-title-md font-bold text-primary">{t("pickerTitle")}</h2>
        <div className="mt-3 flex flex-col gap-2">
          {session.students.map((student) => {
            const status = statusByStudent.get(student.studentId);
            return (
              <Link
                key={student.studentId}
                href={`/teacher/sessions/${session.id}/report?studentId=${student.studentId}`}
                className="flex items-center justify-between rounded-xl bg-surface-container-lowest px-4 py-3 text-body-md text-on-surface shadow-sm hover:shadow-md"
              >
                <span>
                  {student.student.user.displayName}
                  {student.trialSession ? ` · ${tTrial("teacherSession")}` : ""}
                </span>
                {status ? (
                  <span className="rounded bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">{t("reported")}</span>
                ) : (
                  <span className="rounded bg-error-container px-2 py-0.5 text-label-sm font-semibold text-on-error-container">{t("missing")}</span>
                )}
              </Link>
            );
          })}
        </div>
      </DashboardShell>
    );
  }

  const rosterEntry = session.students.find((student) => student.studentId === activeStudentId);
  if (!rosterEntry) notFound();

  const [existing, classRemarkOptions] = await Promise.all([
    prisma.report.findFirst({
      where: { sessionId: session.id, studentId: activeStudentId, reportType: "SESSION_COMPLETION_REPORT" },
      select: {
        id: true,
        status: true,
        attendanceOutcome: true,
        classRemark: true,
        summary: true,
        homework: true,
        notes: true,
        operationalEvents: true,
        rejectionReason: true,
        reopenReason: true,
        reopenDeadline: true,
        ...(session1Ready ? { language: true } : {}),
        attachments: { orderBy: { createdAt: "asc" as const }, select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
      },
    }),
    getClassRemarkOptions(user.academyId),
  ]);
  // 7-day first-submission window (owner 2026-12-06), or a staff-approved reopening (Batch 5 A8): say so
  // before the teacher writes, and let the teacher ask for a reopening when it has closed.
  const windowClosed = !existing && !(await reportSubmissionOpen(prisma, { sessionId: session.id, studentId: activeStudentId, scheduledEnd: session.scheduledEnd, now: new Date() }));
  const latestReopening = windowClosed
    ? await prisma.sessionReportReopening.findFirst({
        where: { sessionId: session.id, studentId: activeStudentId },
        orderBy: { createdAt: "desc" },
        select: { status: true, decisionReason: true },
      })
    : null;
  const [tLifecycle, tSessions, teacherRow] = await Promise.all([
    getTranslations("sessionLifecycle"),
    getTranslations("sessions"),
    prisma.teacher.findUnique({ where: { userId: user.id }, select: { id: true } }),
  ]);
  // The next report this teacher still owes, offered after this one is sent (teacher audit T-062).
  const owed = teacherRow ? await getTeacherReportsToWrite(teacherRow.id, new Date()) : [];
  const following = owed.find((item) => !(item.sessionId === session.id && item.studentId === activeStudentId));
  const zone = user.timezone || "Africa/Cairo";
  const day = localeDateTimeFormat(locale, { timeZone: zone, weekday: "long", day: "numeric", month: "long" });
  const clock = localeDateTimeFormat(locale, { timeZone: zone, hour: "numeric", minute: "2-digit" });

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <BackLink fallback="/teacher/sessions" label={t("back")} rtl={locale === "ar"} />
      <header className="flex flex-col gap-1">
        <h1 className="text-headline-md font-bold text-primary">{t("title")}</h1>
        <p className="text-body-md font-semibold text-on-surface">
          {rosterEntry.student.user.displayName} · {subjectName}
          {rosterEntry.trialSession ? <span className="badge badge--honor ms-2 align-middle">{tTrial("teacherSession")}</span> : null}
        </p>
        <p className="text-body-sm text-on-surface-variant tabular-nums">
          {day.format(session.scheduledStart)} · {clock.format(session.scheduledStart)} – {clock.format(session.scheduledEnd)} · {tSessions("teacher.minutes", { count: session.durationMinutes })}
        </p>
      </header>
      {windowClosed ? (
        <div className="mt-4 flex flex-col gap-3">
          <p role="status" className="rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 text-body-md text-on-surface">
            {t("errors.REPORT_WINDOW_CLOSED")}
          </p>
          {latestReopening?.status === "PENDING" ? (
            <p className="text-body-md text-on-surface">{tLifecycle("reopening.teacherPending")}</p>
          ) : (
            <>
              {latestReopening?.status === "REJECTED" ? (
                <p className="text-body-sm text-on-surface-variant">{tLifecycle("reopening.teacherDeclined", { reason: latestReopening.decisionReason ?? "" })}</p>
              ) : null}
              <ReopeningRequestForm sessionId={session.id} studentId={activeStudentId} locale={locale} />
            </>
          )}
        </div>
      ) : <ReportForm
        sessionId={session.id}
        studentId={activeStudentId}
        classRemarkOptions={classRemarkOptions}
        defaultLanguage={session1Ready ? resolveReportLanguage(rosterEntry.student.reportLanguage) : undefined}
        initial={
          existing
            ? {
                id: existing.id,
                status: existing.status,
                attendanceOutcome: existing.attendanceOutcome,
                classRemark: existing.classRemark,
                summary: existing.summary,
                homework: existing.homework,
                notes: existing.notes ?? "",
                operationalEvents: existing.operationalEvents,
                rejectionReason: existing.rejectionReason,
                reopenReason: existing.reopenReason,
                reopenDeadline: existing.reopenDeadline ? formatSessionDateTime(existing.reopenDeadline, user.timezone, locale) : null,
                ...(session1Ready ? { language: resolveReportLanguage(existing.language) } : {}),
              }
            : null
        }
        next={following ? { href: `/teacher/sessions/${following.sessionId}/report?studentId=${following.studentId}`, name: following.studentName } : null}
        attachments={
          existing
            ? existing.attachments.map((attachment) => ({
                id: attachment.id,
                originalName: attachment.originalName,
                mimeType: attachment.mimeType,
                sizeBytes: Number(attachment.sizeBytes),
              }))
            : []
        }
      />}
    </DashboardShell>
  );
}
