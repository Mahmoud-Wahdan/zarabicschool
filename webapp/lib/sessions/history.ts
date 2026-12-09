import "server-only";

import { prisma } from "../prisma";
import { toSupervisorEvent, type StoredSessionEvent } from "./events";

/**
 * Session history view (Batch 5 B5-20, owner Q4, R48–R52) composed from the append-only sources: session events,
 * report lifecycle events (B5-21), Zoom link audits and notification jobs. Built for the viewer's role on the
 * server: the Admin sees everything inside the academy, including amounts in `financial`; the Supervisor view
 * goes through `toSupervisorEvent` (no money, no teacher-pay events) and never loads amounts. Notification
 * "Delivered" is shown only when the provider reported it (deliveryStatus from the status webhook).
 */
/**
 * Queued / Accepted / Failed / Cancelled from our side; Sent / Delivered / Read only with WhatsApp evidence
 * (R51, Batch 6). ACCEPTED = the gateway took the message, nothing confirmed by WhatsApp yet.
 */
export function notificationState(row: { status: string; deliveryStatus: string | null }): string {
  if (row.deliveryStatus) return row.deliveryStatus;
  if (row.status === "SENT") return "ACCEPTED";
  if (row.status === "FAILED" || row.status === "CANCELLED") return row.status;
  return "QUEUED";
}

export type HistoryItem = {
  id: string;
  at: Date;
  source: "SESSION" | "REPORT" | "LINK" | "NOTIFICATION";
  type: string;
  actorName: string | null;
  actorRole: string | null;
  reason: string | null;
  detail: Record<string, unknown> | null;
  /** Admin only. */
  amount?: { amountMinor: number; currency: string } | null;
};

export async function getSessionHistory(viewer: { academyId: string; role: "ADMIN" | "SUPERVISOR" }, sessionId: string): Promise<HistoryItem[]> {
  const session = await prisma.session.findFirst({ where: { id: sessionId, academyId: viewer.academyId }, select: { id: true } });
  if (!session) return [];
  const [events, reportEvents, linkAudits, jobs] = await Promise.all([
    prisma.sessionEvent.findMany({
      where: { sessionId, academyId: viewer.academyId },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        eventType: true,
        origin: true,
        actorUserId: true,
        actorRole: true,
        before: true,
        after: true,
        reason: true,
        refs: true,
        createdAt: true,
        // Amounts are read only for the Admin view.
        ...(viewer.role === "ADMIN" ? { financial: true } : {}),
        actor: { select: { displayName: true } },
      },
    }),
    prisma.reportEvent.findMany({
      where: { academyId: viewer.academyId, report: { sessionId } },
      orderBy: { createdAt: "asc" },
      select: { id: true, eventType: true, actorRole: true, reason: true, version: true, createdAt: true, actor: { select: { displayName: true } }, report: { select: { student: { select: { user: { select: { displayName: true } } } } } } },
    }),
    prisma.sessionLinkAudit.findMany({
      where: { sessionId, academyId: viewer.academyId },
      orderBy: { createdAt: "asc" },
      select: { id: true, joinUrlChanged: true, hostUrlChanged: true, createdAt: true, changedBy: { select: { displayName: true, role: true } } },
    }),
    prisma.notificationJob.findMany({
      where: { sessionId, academyId: viewer.academyId },
      orderBy: { scheduledFor: "asc" },
      take: 200,
      select: { id: true, kind: true, status: true, deliveryStatus: true, scheduledFor: true, sentAt: true, recipientUser: { select: { displayName: true, role: true } } },
    }),
  ]);

  const items: HistoryItem[] = [];
  for (const row of events) {
    const stored: StoredSessionEvent = { ...row, financial: (row as { financial?: unknown }).financial };
    const visible = viewer.role === "ADMIN" ? stored : toSupervisorEvent(stored);
    if (!visible) continue;
    const financial = viewer.role === "ADMIN" ? (stored.financial as { amountMinor?: unknown; currency?: unknown } | null | undefined) : null;
    items.push({
      id: `e:${row.id}`,
      at: row.createdAt,
      source: "SESSION",
      type: row.eventType,
      actorName: row.actor?.displayName ?? null,
      actorRole: row.actorRole,
      reason: visible.reason,
      detail: { before: visible.before ?? null, after: visible.after ?? null },
      ...(viewer.role === "ADMIN"
        ? { amount: typeof financial?.amountMinor === "number" && typeof financial.currency === "string" ? { amountMinor: financial.amountMinor, currency: financial.currency } : null }
        : {}),
    });
  }
  for (const row of reportEvents) {
    items.push({
      id: `r:${row.id}`,
      at: row.createdAt,
      source: "REPORT",
      type: row.eventType,
      actorName: row.actor?.displayName ?? null,
      actorRole: row.actorRole,
      reason: row.reason,
      detail: { student: row.report?.student.user.displayName ?? null, version: row.version },
    });
  }
  for (const row of linkAudits) {
    items.push({
      id: `l:${row.id}`,
      at: row.createdAt,
      source: "LINK",
      type: "ZOOM_LINK_CHANGED",
      actorName: row.changedBy.displayName,
      actorRole: row.changedBy.role,
      reason: null,
      detail: { joinUrlChanged: row.joinUrlChanged, hostUrlChanged: row.hostUrlChanged },
    });
  }
  for (const row of jobs) {
    const state = notificationState(row);
    items.push({
      id: `n:${row.id}`,
      at: row.sentAt ?? row.scheduledFor,
      source: "NOTIFICATION",
      type: row.kind,
      actorName: row.recipientUser.displayName,
      actorRole: row.recipientUser.role,
      reason: null,
      detail: { state },
    });
  }
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}
