import { getTranslations } from "next-intl/server";

import { Link } from "../../../i18n/navigation";
import { prisma } from "../../../lib/prisma";
import { formatSessionDateTime } from "../../../lib/schedules/display";
import StatusBadge, { type BadgeTone } from "../ui/status-badge";

const TONE: Record<string, BadgeTone> = { PENDING: "pending", APPROVED: "success", REJECTED: "danger" };

/**
 * Batch 5 B5-22 (R54): the teacher's own requests and their status — schedule changes, outage/absence requests
 * and late-report requests. Reuses the existing request kinds; reads are scoped to the teacher's own rows.
 */
export default async function TeacherRequests({ teacherId, userId, academyId, timeZone, locale }: { teacherId: string; userId: string; academyId: string; timeZone: string; locale: string }) {
  const t = await getTranslations("teacherRequests");
  const since = new Date(new Date().getTime() - 60 * 24 * 60 * 60 * 1000);
  const [changes, outages, reopenings] = await Promise.all([
    prisma.sessionChangeRequest.findMany({
      where: { academyId, teacherId, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, status: true, proposedChange: true, createdAt: true, session: { select: { id: true, scheduledStart: true } } },
    }),
    prisma.sessionRequest.findMany({
      where: { academyId, requestedById: userId, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, status: true, reason: true, createdAt: true, session: { select: { id: true, scheduledStart: true } } },
    }),
    prisma.sessionReportReopening.findMany({
      where: { academyId, teacherId, createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, status: true, reason: true, createdAt: true, sessionId: true, studentId: true, session: { select: { scheduledStart: true } } },
    }),
  ]);
  const rows = [
    ...changes.map((row) => ({ id: `c:${row.id}`, kind: "CHANGE", status: row.status as string, text: row.proposedChange, at: row.createdAt, sessionStart: row.session.scheduledStart, href: null as string | null })),
    ...outages.map((row) => ({ id: `o:${row.id}`, kind: "OUTAGE", status: row.status as string, text: row.reason, at: row.createdAt, sessionStart: row.session.scheduledStart, href: null as string | null })),
    ...reopenings.map((row) => ({ id: `r:${row.id}`, kind: "REOPEN", status: row.status as string, text: row.reason, at: row.createdAt, sessionStart: row.session.scheduledStart, href: `/teacher/sessions/${row.sessionId}/report?studentId=${row.studentId}` })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  if (!rows.length) return null;
  return (
    <section className="mt-6 space-y-3" aria-labelledby="teacher-requests-title">
      <h2 id="teacher-requests-title" className="text-headline-sm font-bold text-primary">{t("title")}</h2>
      <ul className="z-card flex flex-col divide-y divide-outline-variant rounded-xl px-5">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-body-md text-on-surface">
                {t(`kinds.${row.kind}`)} · <span className="tabular-nums">{formatSessionDateTime(row.sessionStart, timeZone, locale)}</span>
              </span>
              <span className="text-body-sm text-on-surface-variant" dir="auto">{row.text}</span>
            </span>
            <span className="flex items-center gap-2">
              <StatusBadge tone={TONE[row.status] ?? "neutral"}>{t(`statuses.${row.status}`)}</StatusBadge>
              {row.href && row.status === "APPROVED" ? <Link href={row.href} className="btn btn-outline text-xs">{t("openReport")}</Link> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
