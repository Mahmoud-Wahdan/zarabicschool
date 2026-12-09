import { getTranslations } from "next-intl/server";

import { formatMoney } from "../../../lib/payments/format";
import { prisma } from "../../../lib/prisma";
import { formatSessionDateTime } from "../../../lib/schedules/display";
import { getSessionHistory } from "../../../lib/sessions/history";
import StatusBadge from "../ui/status-badge";

/**
 * Session history and report versions (Batch 5 B5-20 / B5-21) on the Admin/Supervisor session page. The data
 * is shaped for the viewer's role on the server (lib/sessions/history.ts); amounts appear for the Admin only.
 * Collapsed by default so the operational controls stay first.
 */
export default async function SessionHistory({ sessionId, viewer, timeZone, locale }: {
  sessionId: string;
  viewer: { academyId: string; role: "ADMIN" | "SUPERVISOR" };
  timeZone: string;
  locale: string;
}) {
  const t = await getTranslations("sessionHistory");
  const [items, versions] = await Promise.all([
    getSessionHistory(viewer, sessionId),
    prisma.reportVersion.findMany({
      where: { academyId: viewer.academyId, report: { sessionId } },
      orderBy: [{ reportId: "asc" }, { version: "asc" }],
      select: {
        id: true,
        version: true,
        content: true,
        createdAt: true,
        author: { select: { displayName: true } },
        report: { select: { student: { select: { user: { select: { displayName: true } } } } } },
      },
    }),
  ]);
  const label = (prefix: string, key: string) => (t.has(`${prefix}.${key}`) ? t(`${prefix}.${key}`) : key);

  return (
    <section className="z-card mt-6 rounded-xl p-4" aria-labelledby="session-history-title">
      <details>
        <summary className="cursor-pointer text-title-md font-bold text-primary" id="session-history-title">
          {t("title")} <span className="text-label-md font-normal text-on-surface-variant">({items.length})</span>
        </summary>
        {items.length === 0 ? (
          <p className="mt-3 text-body-sm text-on-surface-variant">{t("empty")}</p>
        ) : (
          <ol className="mt-3 flex flex-col divide-y divide-outline-variant">
            {items.map((item) => {
              const state = typeof item.detail?.state === "string" ? item.detail.state : null;
              const student = typeof item.detail?.student === "string" ? item.detail.student : null;
              return (
                <li key={item.id} className="flex flex-col gap-1 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={item.source === "NOTIFICATION" ? "neutral" : item.source === "REPORT" ? "info" : "pending"}>{label("sources", item.source)}</StatusBadge>
                    <span className="text-body-md font-semibold text-on-surface">{label("types", item.type)}</span>
                    {state ? <span className="text-label-sm text-on-surface-variant">· {label("states", state)}</span> : null}
                    {student ? <span className="text-label-sm text-on-surface-variant">· {student}</span> : null}
                    {item.amount ? <span className="text-label-sm font-semibold text-primary tabular-nums">· {formatMoney(item.amount.amountMinor, item.amount.currency, locale)}</span> : null}
                  </div>
                  <p className="text-label-sm text-on-surface-variant">
                    <span className="tabular-nums">{formatSessionDateTime(item.at, timeZone, locale)}</span>
                    {item.actorName ? ` · ${item.actorName}` : ` · ${t("system")}`}
                    {item.actorRole ? ` (${item.actorRole})` : ""}
                  </p>
                  {item.reason ? <p className="text-body-sm text-on-surface" dir="auto">{item.reason}</p> : null}
                </li>
              );
            })}
          </ol>
        )}
        {versions.length > 0 ? (
          <div className="mt-4 flex flex-col gap-2">
            <h3 className="text-label-md font-bold text-primary">{t("versionsTitle")}</h3>
            {versions.map((version) => {
              const content = version.content as { summary?: unknown; homework?: unknown; attendanceOutcome?: unknown };
              return (
                <details key={version.id} className="rounded-lg border border-outline-variant bg-surface-container-lowest p-3">
                  <summary className="cursor-pointer text-body-sm text-on-surface">
                    {t("versionLine", { version: version.version, student: version.report?.student.user.displayName ?? "—", author: version.author.displayName })}
                    <span className="ms-2 text-label-sm text-on-surface-variant tabular-nums">{formatSessionDateTime(version.createdAt, timeZone, locale)}</span>
                  </summary>
                  <dl className="mt-2 grid gap-1 text-body-sm" dir="auto">
                    {typeof content.attendanceOutcome === "string" ? <div><dt className="inline font-semibold">{t("attendance")}: </dt><dd className="inline">{label("outcomes", content.attendanceOutcome)}</dd></div> : null}
                    {typeof content.summary === "string" ? <div><dt className="inline font-semibold">{t("summary")}: </dt><dd className="inline">{content.summary}</dd></div> : null}
                    {typeof content.homework === "string" ? <div><dt className="inline font-semibold">{t("homework")}: </dt><dd className="inline">{content.homework}</dd></div> : null}
                  </dl>
                </details>
              );
            })}
          </div>
        ) : null}
      </details>
    </section>
  );
}
