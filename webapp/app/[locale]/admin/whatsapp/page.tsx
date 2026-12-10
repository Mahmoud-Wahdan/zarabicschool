import { getLocale, getTranslations } from "next-intl/server";

import DashboardShell from "@/app/_components/dashboard-shell";
import WhatsAppAdminPanel from "@/app/_components/whatsapp/whatsapp-admin-panel";
import PageHeader from "@/app/_components/ui/page-header";
import { requireRole } from "@/lib/dal";
import { getWhatsAppContactNumber } from "@/lib/messaging/contact-number";
import { isWhatsAppDeliveryReady } from "@/lib/messaging/readiness";
import { getRecentWhatsAppFailures, WHATSAPP_FAILURE_LOOKBACK_DAYS } from "@/lib/messaging/failures";
import { loadGatewayState } from "@/lib/messaging/gateway-store";
import { prisma } from "@/lib/prisma";
import { localeDateTimeFormat } from "../../../../lib/schedules/display";

export async function generateMetadata() {
  const t = await getTranslations("whatsappAdmin");
  return { title: t("title") };
}

/**
 * Admin-only WhatsApp page (slice d, Batch 6): WAHA gateway status (persisted supervision
 * state + server-side probe, resume after a restriction), the site contact number
 * (AcademySettings) and individual messages. Supervisors are redirected by
 * requireRole — individual messages are an Admin permission.
 */
export default async function WhatsAppAdminPage() {
  const user = await requireRole("ADMIN");
  const t = await getTranslations("whatsappAdmin");
  const locale = await getLocale();
  const now = new Date();
  const [ready, contactNumber, recipients, failures, gatewayState] = await Promise.all([
    isWhatsAppDeliveryReady(),
    getWhatsAppContactNumber(user.academyId),
    prisma.user.findMany({
      where: { academyId: user.academyId, isActive: true, phone: { not: null } },
      orderBy: { displayName: "asc" },
      take: 500,
      select: { id: true, displayName: true, username: true, role: true },
    }),
    getRecentWhatsAppFailures(user.academyId, now),
    loadGatewayState().catch(() => null),
  ]);
  const when = localeDateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", { timeZone: user.timezone || "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });

  return (
    <DashboardShell role={user.role} userName={user.displayName} timezone={user.timezone}>
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} subtitle={t("subtitle")} />
      <section id="failures" className="z-card mb-4 scroll-mt-24 rounded-xl p-4 sm:p-6" aria-labelledby="wa-failures">
        <h2 id="wa-failures" className="text-title-md font-semibold text-on-surface">{t("failuresTitle", { days: WHATSAPP_FAILURE_LOOKBACK_DAYS })}</h2>
        {failures.length ? (
          <>
            <p className="mt-1 text-body-sm text-on-surface-variant">{t("failuresHint")}</p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-start text-body-sm">
                <thead className="border-b border-outline-variant text-label-sm text-on-surface-variant">
                  <tr>
                    <th className="px-3 py-2 text-start">{t("failuresRecipient")}</th>
                    <th className="px-3 py-2 text-start">{t("failuresKind")}</th>
                    <th className="px-3 py-2 text-start">{t("failuresWhen")}</th>
                    <th className="px-3 py-2 text-start">{t("failuresError")}</th>
                  </tr>
                </thead>
                <tbody>
                  {failures.map((job) => (
                    <tr key={job.id} className="border-b border-outline-variant last:border-0 align-top">
                      <td className="px-3 py-2">
                        <span className="block text-on-surface">{job.recipientUser.displayName}</span>
                        <span className="block text-label-sm text-on-surface-variant tabular-nums" dir="ltr">{job.recipientUser.phone ?? t("failuresNoPhone")}</span>
                      </td>
                      <td className="px-3 py-2 font-mono text-label-sm text-on-surface-variant">{job.kind}</td>
                      <td className="px-3 py-2 text-on-surface-variant tabular-nums">{when.format(job.scheduledFor)}</td>
                      <td className="px-3 py-2 text-on-surface-variant">{job.lastError ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="mt-1 text-body-sm text-on-surface-variant">{t("failuresEmpty", { days: WHATSAPP_FAILURE_LOOKBACK_DAYS })}</p>
        )}
      </section>
      <WhatsAppAdminPanel
        ready={ready}
        initialContactNumber={contactNumber ?? ""}
        recipients={recipients}
        initialState={gatewayState}
        now={now.toISOString()}
        timeZone={user.timezone || "Africa/Cairo"}
        locale={locale}
      />
    </DashboardShell>
  );
}
