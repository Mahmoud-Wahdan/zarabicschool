import { getTranslations } from "next-intl/server";

import { Link } from "../../../i18n/navigation";
import { gatewayAlert } from "../../../lib/messaging/gateway-state";
import { loadGatewayState } from "../../../lib/messaging/gateway-store";
import { formatDateTime } from "../../../lib/schedules/display";

/**
 * Admin dashboard warning (Batch 6, D6): shown only while the WhatsApp gateway is down,
 * needs manual action, is paused by a restriction, or the worker has stopped checking in.
 * Same alert treatment as the other dashboard warnings; details live on /admin/whatsapp.
 */
export default async function WhatsAppGatewayBanner({ timeZone, locale, now }: { timeZone: string; locale: string; now: Date }) {
  const state = await loadGatewayState().catch(() => null);
  const alert = gatewayAlert(state, now);
  if (!state || !alert) return null;
  const t = await getTranslations("whatsappAdmin");
  const lines = alert.reasons.map((reason) => {
    if (reason === "DOWN") return t("bannerDown", { since: formatDateTime(state.outageSince!, timeZone, locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB") });
    if (reason === "MANUAL") return t("bannerManual");
    if (reason === "RESTRICTED") return t("bannerRestricted");
    return t("bannerWorkerStale");
  });

  return (
    <section className="mt-4 flex flex-col gap-3 rounded-xl border border-error bg-error-container p-4 text-on-error-container sm:flex-row sm:items-center sm:justify-between" role="alert">
      <div className="space-y-1">
        <p className="font-semibold">{t("bannerTitle")}</p>
        <ul className="space-y-0.5 text-body-sm">
          {lines.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </div>
      <Link href="/admin/whatsapp" className="btn btn-primary shrink-0">
        {t("bannerOpen")}
      </Link>
    </section>
  );
}
