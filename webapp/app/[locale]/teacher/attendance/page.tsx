import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import TeacherReportsTabs from "../../../_components/reports/teacher-reports-tabs";
import Icon from "../../../_components/ui/icon";
import StatusBadge from "../../../_components/ui/status-badge";
import { Link } from "../../../../i18n/navigation";
import { requireRole } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";
import PageHeader from "../../../_components/ui/page-header";

export async function generateMetadata() {
  const t = await getTranslations("attendance");
  return { title: `${t("teacher.title")} | Zarabicschool` };
}

/**
 * Reports · History (Batch D; regrouped after the teacher audit, 2026-12-10): past sessions by
 * month, one row per student with the attendance written from approved reports and the report
 * status; a missing report links to its form. Cancelled classes need no report and missed ones
 * show why — a missing report never changes the session status.
 */
export default async function TeacherAttendancePage() {
  const user = await requireRole("TEACHER");
  const locale = await getLocale();
  const [t, tHub] = await Promise.all([getTranslations("attendance"), getTranslations("teacherReportsHub")]);
  const now = new Date();
  const zone = user.timezone || "Africa/Cairo";
  const sessions = await prisma.session.findMany({
    where: { academyId: user.academyId, teacher: { userId: user.id }, scheduledEnd: { lt: now } },
    orderBy: { scheduledStart: "desc" },
    take: 30,
    select: {
      id: true,
      status: true,
      scheduledStart: true,
      subject: { select: { nameAr: true, nameEn: true } },
      students: {
        select: {
          studentId: true,
          attendanceStatus: true,
          student: { select: { user: { select: { displayName: true } } } },
        },
      },
      reports: { select: { studentId: true, status: true } },
    },
  });
  const subjectName = (subject: { nameEn: string; nameAr: string }) => (locale === "ar" ? subject.nameAr : subject.nameEn);
  const reportStatusFor = (session: { reports: { studentId: string; status: string }[] }, studentId: string) =>
    session.reports.find((report) => report.studentId === studentId)?.status ?? "MISSING";
  const monthFormat = localeDateTimeFormat(locale, { timeZone: zone, month: "long", year: "numeric" });
  const dayFormat = localeDateTimeFormat(locale, { timeZone: zone, weekday: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const months = new Map<string, typeof sessions>();
  for (const session of sessions) {
    const label = monthFormat.format(session.scheduledStart);
    months.set(label, [...(months.get(label) ?? []), session]);
  }

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={tHub("title")} subtitle={t("teacher.subtitle")} />
      <TeacherReportsTabs active="history" t={tHub} />

      {[...months.entries()].map(([month, rows]) => (
        <section key={month} aria-label={month} className="flex flex-col gap-2">
          <h2 className="text-title-md font-semibold text-primary">{month}</h2>
          <ul className="z-card flex flex-col divide-y divide-outline-variant rounded-xl">
            {rows.flatMap((session) => {
              const roster = session.students.length ? session.students : [null];
              return roster.map((row) => {
                const report = row ? reportStatusFor(session, row.studentId) : null;
                return (
                  <li key={`${session.id}:${row?.studentId ?? "none"}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
                    <div className="min-w-0">
                      <p className={`text-body-md font-semibold ${session.status === "CANCELLED" ? "text-on-surface-variant line-through" : "text-on-surface"}`}>
                        {row ? row.student.user.displayName : t("noStudents")} · {subjectName(session.subject)}
                      </p>
                      <p className="text-label-md text-on-surface-variant tabular-nums">{dayFormat.format(session.scheduledStart)}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {session.status === "CANCELLED" ? (
                        <StatusBadge tone="neutral" icon="cancel">{t("teacher.cancelledNoReport")}</StatusBadge>
                      ) : session.status === "MISSED" ? (
                        <StatusBadge tone="danger" icon="event_busy">{t("teacher.missedNoReport")}</StatusBadge>
                      ) : row ? (
                        <>
                          <StatusBadge
                            tone={row.attendanceStatus === "ATTENDED" ? "success" : row.attendanceStatus === "STUDENT_ABSENT" ? "danger" : "neutral"}
                            icon={row.attendanceStatus === "ATTENDED" ? "check_circle" : row.attendanceStatus === "STUDENT_ABSENT" ? "person_off" : "hourglass_empty"}
                          >
                            {t(`attendanceStatuses.${row.attendanceStatus}`)}
                          </StatusBadge>
                          {report === "MISSING" || report === "REJECTED" || report === "REOPENED" ? (
                            <Link
                              href={`/teacher/sessions/${session.id}/report?studentId=${row.studentId}`}
                              className="btn btn-outline min-h-11 px-3"
                            >
                              <Icon name="edit_note" size={16} />
                              <span>{report === "MISSING" ? t("teacher.writeReport") : t(`reportStatuses.${report}`)}</span>
                            </Link>
                          ) : (
                            <StatusBadge tone={report === "APPROVED" ? "success" : "info"} icon={report === "APPROVED" ? "verified" : "hourglass_top"}>
                              {t(`reportStatuses.${report}`)}
                            </StatusBadge>
                          )}
                        </>
                      ) : null}
                    </div>
                  </li>
                );
              });
            })}
          </ul>
        </section>
      ))}
      {!sessions.length ? (
        <p className="z-card rounded-xl p-5 text-body-sm text-on-surface-variant">{t("teacher.empty")}</p>
      ) : null}
    </DashboardShell>
  );
}
