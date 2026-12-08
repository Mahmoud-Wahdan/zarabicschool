import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "../../_components/dashboard-shell";
import ActivitySummary from "../../_components/dashboard/activity-summary";
import EmptyState from "../../_components/ui/empty-state";
import { getReportForViewer } from "../../../lib/reports/visibility";
import PageHeader from "../../_components/ui/page-header";
import { requireRole } from "../../../lib/dal";
import { prisma } from "../../../lib/prisma";
import { Link } from "../../../i18n/navigation";

import AnnouncementsWidget from "../../_components/announcements/announcements-widget";
import EvaluationPromptCard from "../../_components/evaluations/evaluation-prompt-card";
import TrialWorkflowCard from "../../_components/trials/trial-workflow-card";
import { getJoinWindowMinutes } from "../../../lib/sessions/join-window";
import { getTrialDashboardEntries } from "../../../lib/trials/dashboard";
import ChildOverview from "../../_components/dashboard/child-overview";
import { getChildOverviews, getLatestObjectives } from "../../../lib/dashboard/family-overview";
export async function generateMetadata() {
  const t = await getTranslations("dashboard");
  return { title: `${t("guardian.title")} | Zarabicschool` };
}

export default async function GuardianDashboard({ searchParams }: { searchParams: Promise<{ child?: string; activity?: string }> }) {
  const user = await requireRole("GUARDIAN");
  const [t, locale] = await Promise.all([getTranslations("dashboard"), getLocale()]);
  const params = await searchParams;
  const now = new Date();
  const scope = { academyId: user.academyId, guardian: { userId: user.id } };
  const [children, calendar, activity] = await Promise.all([
    prisma.student.findMany({ where: scope, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, user: { select: { displayName: true } } } }),
    getTranslations("calendar"), getTranslations("activity"),
  ]);
  const child = children.find(row => row.id === params.child) ?? children[0];
  const [trialEntries, joinWindowMinutes] = await Promise.all([
    child
      ? prisma.$transaction((tx) => getTrialDashboardEntries(tx, {
          academyId: user.academyId,
          actorId: user.id,
          studentIds: [child.id],
        }), { maxWait: 10_000, timeout: 30_000 })
      : Promise.resolve([]),
    getJoinWindowMinutes(user.academyId),
  ]);
  const trialEntry = trialEntries[0];
  const viewer = { userId: user.id, role: user.role, academyId: user.academyId };
  // Every linked child at a glance (owner, 2026-12-06); guardians may see invoices (CONTEXT §12).
  const childIds = children.map((row) => row.id);
  const [overviews, objectives, latest] = await Promise.all([
    getChildOverviews(user.academyId, childIds, now, { withInvoices: true }),
    Promise.all(childIds.map((id) => getLatestObjectives(viewer, id))),
    child
      ? prisma.report.findFirst({ where: { academyId: user.academyId, studentId: child.id }, orderBy: { submittedAt: "desc" }, select: { sessionId: true } })
      : null,
  ]);
  const feedback = latest && child && await getReportForViewer(viewer, latest.sessionId, child.id);
  const zone = user.timezone || "Africa/Cairo";
  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader title={t("guardian.title")} subtitle={t("guardian.welcome", { name: user.displayName })} />

      {children.length ? (
        <section aria-labelledby="guardian-children">
          <h2 id="guardian-children" className="sr-only">{t("family.childrenTitle")}</h2>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {children.map((row, index) => (
              <ChildOverview
                key={row.id}
                overview={overviews[index]}
                name={row.user.displayName}
                objectives={objectives[index]?.objectives ?? null}
                now={now}
                timeZone={zone}
                locale={locale}
                joinWindowMinutes={joinWindowMinutes}
                links={{ schedule: `/guardian/calendar?child=${row.id}`, reports: "/guardian/reports", invoices: "/guardian/invoices" }}
              />
            ))}
          </div>
        </section>
      ) : <EmptyState icon="person_off" title={calendar("noChildren")} />}

      {children.length > 1 && <nav aria-label={calendar("childTabs")} className="mt-6 flex flex-wrap gap-2">
        {children.map(row => <Link key={row.id} prefetch={false} href={{ pathname: "/guardian", query: { child: row.id, activity: params.activity } }}
          className={row.id === child.id ? "btn btn-primary" : "btn btn-outline"} aria-current={row.id === child.id ? "page" : undefined}>
          {row.user.displayName}
        </Link>)}
      </nav>}
      {child && trialEntry ? <div id="free-trial" className="mt-4 scroll-mt-24">
        <TrialWorkflowCard
          key={child.id}
          entry={trialEntry}
          studentName={child.user.displayName}
          timeZone={zone}
          now={now.toISOString()}
          joinWindowMinutes={joinWindowMinutes}
        />
      </div> : null}
      {child ? <>
        <section className="z-card mt-4 rounded-xl p-4 sm:p-6" aria-labelledby="guardian-feedback">
          <h2 id="guardian-feedback" className="text-title-md font-semibold text-on-surface-variant">{child.user.displayName} · {activity("feedback")}</h2>
          {feedback ? <p lang={feedback.language} dir="auto" className="mt-2 line-clamp-4 whitespace-pre-line text-body-md">{feedback.summary}</p>
            : <p className="mt-2 text-body-sm text-on-surface-variant">{activity("noFeedback")}</p>}
          {feedback?.homework ? <div className="mt-3">
            <h3 className="text-label-md font-semibold text-on-surface">{t("family.latestHomework")}</h3>
            <p lang={feedback.language} dir="auto" className="mt-1 line-clamp-4 whitespace-pre-line text-body-sm text-on-surface-variant">{feedback.homework}</p>
          </div> : null}
          <Link href="/guardian/reports" className="btn btn-outline mt-3">
            {t("guardian.actions.reports")}
          </Link>
        </section>
        <ActivitySummary user={user} now={now} query={params} childId={child.id} />
      </> : null}
      <AnnouncementsWidget academyId={user.academyId} timeZone={zone} />
      <EvaluationPromptCard userId={user.id} academyId={user.academyId} role="GUARDIAN" />
    </DashboardShell>
  );
}
