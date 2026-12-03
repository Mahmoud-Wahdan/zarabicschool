import { getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import PageHeader from "../../../_components/ui/page-header";
import { requireRoles } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";
import TrialManagementPanel from "../trial-management-panel";

export default async function AdminTrialsPage() {
  const user = await requireRoles(["ADMIN", "SUPERVISOR"]);
  const t = await getTranslations("trialManagementUI");
  const entitlements = await prisma.trialEntitlement.findMany({
    where: { academyId: user.academyId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      studentId: true,
      source: true,
      status: true,
      grantReason: true,
      createdAt: true,
      student: { select: { id: true, user: { select: { displayName: true, phone: true } } } },
      bookingRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, preferredStartAt: true, timezone: true, status: true, decisionReason: true } },
      trialSessions: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          id: true,
          status: true,
          cancelledAt: true,
          completedAt: true,
          sessionStudent: {
            select: {
              studentId: true,
              session: {
                select: {
                  id: true,
                  scheduledStart: true,
                  scheduledEnd: true,
                  timezone: true,
                  status: true,
                  teacherId: true,
                  teacher: { select: { user: { select: { displayName: true } } } },
                  subjectId: true,
                  subject: { select: { nameAr: true, nameEn: true } },
                  zoomJoinUrl: true,
                  zoomHostUrl: true,
                },
              },
            },
          },
        },
      },
      events: {
        where: user.role === "ADMIN" ? {} : { eventType: { not: "CONVERSION_CONFIRMED" } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, eventType: true, reason: true, createdAt: true },
      },
    },
  });
  const reportPairs = entitlements.flatMap((entitlement) => entitlement.trialSessions.map((trialSession) => ({
    studentId: trialSession.sessionStudent.studentId,
    sessionId: trialSession.sessionStudent.session.id,
  })));
  const reports = reportPairs.length
    ? await prisma.report.findMany({
      where: { academyId: user.academyId, OR: reportPairs },
      orderBy: { submittedAt: "desc" },
      select: { id: true, sessionId: true, studentId: true, status: true, attendanceOutcome: true, summary: true, homework: true, rejectionReason: true, submittedAt: true },
    })
    : [];
  const reportBySessionStudent = new Map<string, (typeof reports)[number]>();
  for (const report of reports) {
    const key = `${report.sessionId}:${report.studentId}`;
    if (!reportBySessionStudent.has(key)) reportBySessionStudent.set(key, report);
  }
  const initialItems = entitlements.map((entitlement) => ({
    id: entitlement.id,
    studentId: entitlement.studentId,
    source: entitlement.source,
    status: entitlement.status,
    grantReason: entitlement.grantReason,
    createdAt: entitlement.createdAt.toISOString(),
    student: {
      id: entitlement.student.id,
      user: entitlement.student.user,
    },
    bookingRequests: entitlement.bookingRequests.map((booking) => ({
      ...booking,
      preferredStartAt: booking.preferredStartAt.toISOString(),
    })),
    trialSessions: entitlement.trialSessions.map((trialSession) => {
      const session = trialSession.sessionStudent.session;
      const report = reportBySessionStudent.get(`${session.id}:${trialSession.sessionStudent.studentId}`);
      return {
        ...trialSession,
        cancelledAt: trialSession.cancelledAt?.toISOString() ?? null,
        completedAt: trialSession.completedAt?.toISOString() ?? null,
        sessionStudent: {
          studentId: trialSession.sessionStudent.studentId,
          session: {
            ...session,
            scheduledStart: session.scheduledStart.toISOString(),
            scheduledEnd: session.scheduledEnd.toISOString(),
            reports: report ? [{ ...report, submittedAt: report.submittedAt.toISOString() }] : [],
          },
        },
      };
    }),
    events: entitlement.events.map((event) => ({ ...event, createdAt: event.createdAt.toISOString() })),
  }));
  const studentIds = [...new Set(entitlements.map((entitlement) => entitlement.studentId))];
  const conversions = user.role === "ADMIN" && studentIds.length
    ? await prisma.trialConversion.findMany({
      where: { academyId: user.academyId, studentId: { in: studentIds } },
      select: { studentId: true, confirmedAt: true },
    })
    : [];
  const teachers = await prisma.teacher.findMany({
    where: { academyId: user.academyId, approvalStatus: "APPROVED", user: { isActive: true } },
    orderBy: { user: { displayName: "asc" } },
    select: {
      id: true,
      user: { select: { displayName: true } },
      subjects: {
        where: { subject: { isActive: true } },
        select: { subject: { select: { id: true, nameAr: true, nameEn: true } } },
      },
    },
  });

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <TrialManagementPanel
        initialItems={initialItems}
        initialCursor={initialItems.length === 100 ? initialItems[initialItems.length - 1]?.id ?? null : null}
        teachers={teachers.map((teacher) => ({
          id: teacher.id,
          displayName: teacher.user.displayName,
          subjects: teacher.subjects.map(({ subject }) => subject),
        }))}
        conversions={conversions.map((conversion) => ({
          ...conversion,
          confirmedAt: conversion.confirmedAt.toISOString(),
        }))}
        role={user.role === "ADMIN" ? "ADMIN" : "SUPERVISOR"}
        timeZone={user.timezone || "Africa/Cairo"}
        now={new Date().toISOString()}
      />
    </DashboardShell>
  );
}
