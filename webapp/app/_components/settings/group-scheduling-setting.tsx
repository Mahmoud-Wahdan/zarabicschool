"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Link, useRouter } from "../../../i18n/navigation";

type Counts = { upcomingSessions: number; activeSeries: number };

/**
 * Batch 5 D5: the academy's group scheduling switch. Turning it off with group bookings still ahead asks the
 * Admin to choose explicitly: keep them (nothing is cancelled, re-credited or re-settled) or review them
 * first in the sessions list, where each one can be cancelled or rescheduled through the normal workflows.
 */
export default function GroupSchedulingSetting({ initialEnabled, initialCounts }: { initialEnabled: boolean; initialCounts: Counts }) {
  const t = useTranslations("academySettings.groupScheduling");
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [pending, setPending] = useState<Counts | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);

  async function update(nextEnabled: boolean, existingBookings?: "KEEP") {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/settings/group-scheduling", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled, ...(existingBookings ? { existingBookings } : {}) }),
      });
      const payload = await response.json().catch(() => null);
      if (response.status === 409 && payload?.error?.code === "GROUP_BOOKINGS_DECISION_REQUIRED") {
        setPending({ upcomingSessions: payload.error.upcomingSessions ?? 0, activeSeries: payload.error.activeSeries ?? 0 });
        return;
      }
      if (!response.ok) throw new Error("Group scheduling setting failed to save");
      setEnabled(nextEnabled);
      setPending(null);
      setFeedback("saved");
      router.refresh();
    } catch {
      setFeedback("error");
    } finally {
      setSaving(false);
    }
  }

  function toggle(nextEnabled: boolean) {
    if (!nextEnabled && (initialCounts.upcomingSessions > 0 || initialCounts.activeSeries > 0)) {
      setPending(initialCounts);
      return;
    }
    void update(nextEnabled);
  }

  return (
    <section className="z-card space-y-3 rounded-xl p-4" aria-labelledby="group-scheduling-heading">
      <h2 id="group-scheduling-heading" className="text-title-md font-bold text-primary">{t("title")}</h2>
      <label className="flex w-fit items-center gap-3 text-body-md font-semibold text-on-surface">
        <input
          type="checkbox"
          role="switch"
          className="h-5 w-5 accent-primary disabled:opacity-50"
          checked={enabled}
          disabled={saving || pending !== null}
          aria-describedby="group-scheduling-help"
          onChange={(event) => toggle(event.currentTarget.checked)}
        />
        {t("label")}
      </label>
      <p id="group-scheduling-help" className="text-body-sm text-on-surface-variant">{t("hint")}</p>
      {pending ? (
        <div role="alertdialog" aria-labelledby="group-bookings-title" className="space-y-3 rounded-lg border border-tertiary-container bg-tertiary-fixed/40 p-4">
          <p id="group-bookings-title" className="font-semibold text-on-surface">
            {t("existingTitle", { sessions: pending.upcomingSessions, series: pending.activeSeries })}
          </p>
          <p className="text-body-sm text-on-surface-variant">{t("existingHint")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving} onClick={() => void update(false, "KEEP")} className="btn btn-primary disabled:opacity-50">
              {t("keepAndTurnOff")}
            </button>
            <Link href="/admin/sessions" className="btn btn-outline">{t("reviewFirst")}</Link>
            <button type="button" disabled={saving} onClick={() => setPending(null)} className="rounded-xl px-4 py-2 text-sm text-primary underline-offset-4 hover:underline">
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : null}
      <p role="status" className="text-body-sm text-on-surface-variant">{saving ? t("saving") : feedback ? t(feedback) : null}</p>
    </section>
  );
}
