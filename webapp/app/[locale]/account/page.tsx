import { getTranslations } from "next-intl/server";

import DashboardShell from "../../_components/dashboard-shell";
import PageHeader from "../../_components/ui/page-header";
import { requireRoles } from "../../../lib/dal";
import { prisma } from "../../../lib/prisma";
import ProfileForm from "./profile-form";
import ChangePasswordForm from "../change-password/change-password-form";
import TimeZoneForm from "./time-zone-form";
import SignOutEverywhere from "./sign-out-everywhere";

export async function generateMetadata() {
  const t = await getTranslations("account");
  return { title: `${t("title")} | Zarabicschool` };
}

/** Every signed-in role: their own account settings (S-03 time zone). */
export default async function AccountPage() {
  const user = await requireRoles(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  const t = await getTranslations("account");
  const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { timezone: true, timezoneSource: true, dateOfBirth: true, email: true, phone: true, preferredLanguage: true } });
  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={stored.timezone}>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <section className="z-card mt-6 rounded-xl p-5 sm:p-6">
        <ProfileForm initial={{ dateOfBirth: stored.dateOfBirth?.toISOString().slice(0, 10) ?? "", displayName: user.displayName, username: user.username, email: stored.email ?? "", phone: stored.phone ?? "", preferredLanguage: stored.preferredLanguage }} />
      </section>
      <details className="z-card mt-6 rounded-xl p-5 sm:p-6">
        <summary className="cursor-pointer text-title-md font-semibold text-primary">{t("profile.password")}</summary>
        <div className="mt-4 max-w-xl"><ChangePasswordForm username={user.username} role={user.role} /></div>
      </details>
      <section className="z-card mt-6 rounded-xl p-5 sm:p-6">
        <TimeZoneForm current={stored.timezone} source={stored.timezoneSource} />
      </section>
      <section className="z-card mt-6 rounded-xl p-5 sm:p-6">
        <SignOutEverywhere />
      </section>
    </DashboardShell>
  );
}
