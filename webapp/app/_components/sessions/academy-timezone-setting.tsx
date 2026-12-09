"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

/**
 * Admin-only academy time zone (Batch 5 B5-02, owner Q5): the zone in which the one-month reschedule
 * window is counted. Supervisors never see it (system settings, CONTEXT §4).
 */
export default function AcademyTimeZoneSetting({ initialTimeZone, timeZones }: { initialTimeZone: string; timeZones: string[] }) {
  const t = useTranslations("sessionsAdmin.academyTimeZone");
  const [timeZone, setTimeZone] = useState(initialTimeZone);
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The server's list (the one it validates against), so server and browser render the same options.
  const zones = timeZones.includes(initialTimeZone) ? timeZones : [initialTimeZone, ...timeZones];

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setNote(null);
    setSaving(true);
    try {
      const response = await fetch("/api/admin/settings/academy-timezone", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ timeZone }),
      });
      if (response.ok) {
        const payload = (await response.json()) as { data: { timeZone: string } };
        setNote(t("saved", { timeZone: payload.data.timeZone }));
      } else {
        setNote(t("error"));
      }
    } catch {
      setNote(t("error"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="z-card space-y-3 rounded-xl p-4" onSubmit={save}>
      <h2 className="text-title-md font-bold text-primary">{t("title")}</h2>
      <p className="text-body-sm text-on-surface-variant">{t("hint")}</p>
      <label className="flex flex-col gap-1 text-label-sm text-on-surface-variant">
        {t("label")}
        <select className="z-input w-full max-w-72" dir="ltr" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} required>
          {zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
        </select>
      </label>
      <button type="submit" className="btn btn-soft" disabled={saving}>
        {t("save")}
      </button>
      {note ? (
        <p role="status" className="text-body-sm text-on-surface-variant">
          {note}
        </p>
      ) : null}
    </form>
  );
}
