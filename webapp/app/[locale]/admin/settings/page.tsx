import { getTranslations } from "next-intl/server";

import DashboardShell from "../../../_components/dashboard-shell";
import PageHeader from "../../../_components/ui/page-header";
import AcademyTimeZoneSetting from "../../../_components/sessions/academy-timezone-setting";
import GroupPayrollPolicySetting from "../../../_components/settings/group-payroll-policy-setting";
import GroupSchedulingSetting from "../../../_components/settings/group-scheduling-setting";
import { Link } from "../../../../i18n/navigation";
import { requireRole } from "../../../../lib/dal";
import { getGroupPayrollPolicy } from "../../../../lib/payroll/group-policy";
import { prisma } from "../../../../lib/prisma";
import { getAcademyTimeZone } from "../../../../lib/scheduling/academy-timezone";
import { countActiveGroupBookings, getShowGroupScheduling } from "../../../../lib/sessions/group-scheduling";

export async function generateMetadata() {
  const t = await getTranslations("academySettings");
  return { title: `${t("title")} | Zarabicschool` };
}

/** Batch 5 D5: the academy's own policies, in one Admin-only place (Supervisors never see system settings). */
export default async function AcademySettingsPage() {
  const user = await requireRole("ADMIN");
  const t = await getTranslations("academySettings");
  const [groupEnabled, counts, payrollPolicy, timeZone] = await Promise.all([
    getShowGroupScheduling(user.academyId),
    countActiveGroupBookings(user.academyId),
    getGroupPayrollPolicy(prisma, user.academyId),
    getAcademyTimeZone(user.academyId),
  ]);
  const elsewhere = [
    { href: "/admin/renewals", label: t("links.renewalGrace") },
    { href: "/admin/whatsapp", label: t("links.whatsapp") },
    { href: "/admin/billing", label: t("links.billing") },
    { href: "/admin/sessions", label: t("links.joinWindow") },
  ];

  return (
    <DashboardShell role={user.role} userName={user.displayName}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <div className="grid gap-4 lg:grid-cols-2">
        <GroupSchedulingSetting initialEnabled={groupEnabled} initialCounts={counts} />
        <GroupPayrollPolicySetting initialPolicy={payrollPolicy} />
        <AcademyTimeZoneSetting initialTimeZone={timeZone} timeZones={Intl.supportedValuesOf("timeZone")} />
        <section className="z-card space-y-3 rounded-xl p-4" aria-labelledby="settings-elsewhere-heading">
          <h2 id="settings-elsewhere-heading" className="text-title-md font-bold text-primary">{t("links.title")}</h2>
          <ul className="space-y-2">
            {elsewhere.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="text-body-md font-semibold text-primary underline-offset-4 hover:underline">{item.label}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </DashboardShell>
  );
}
