import DashboardShell from "../../../_components/dashboard-shell";
import PageHeader from "../../../_components/ui/page-header";
import EmptyState from "../../../_components/ui/empty-state";
import { requireRoles } from "../../../../lib/dal";
import { prisma } from "../../../../lib/prisma";

export default async function AdminTrialsPage() {
  const user = await requireRoles(["ADMIN", "SUPERVISOR"]);
  const entitlements = await prisma.trialEntitlement.findMany({
    where: { academyId: user.academyId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      source: true,
      status: true,
      grantReason: true,
      createdAt: true,
      student: { select: { id: true, user: { select: { displayName: true } } } },
      bookingRequests: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, preferredStartAt: true, timezone: true, status: true, decisionReason: true } },
      trialSessions: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, status: true, cancelledAt: true, completedAt: true } },
    },
  });

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title="Free trials" subtitle="Trial requests and lifecycle decisions" />
      {entitlements.length ? (
        <div className="grid gap-3">
          {entitlements.map((entitlement) => (
            <section key={entitlement.id} className="z-card rounded-xl p-4">
              <h2 className="font-semibold text-primary">{entitlement.student.user.displayName}</h2>
              <p className="text-body-sm text-on-surface-variant">{entitlement.source} · {entitlement.status}</p>
              {entitlement.grantReason ? <p className="mt-1 text-body-sm">{entitlement.grantReason}</p> : null}
              {entitlement.bookingRequests[0] ? (
                <p className="mt-2 text-label-sm text-on-surface-variant">
                  Request: {entitlement.bookingRequests[0].status} · {entitlement.bookingRequests[0].preferredStartAt.toISOString()}
                </p>
              ) : null}
              {entitlement.trialSessions[0] ? (
                <p className="mt-1 text-label-sm text-on-surface-variant">Session: {entitlement.trialSessions[0].status}</p>
              ) : null}
            </section>
          ))}
        </div>
      ) : (
        <EmptyState icon="event_available" title="No trial opportunities" />
      )}
    </DashboardShell>
  );
}
