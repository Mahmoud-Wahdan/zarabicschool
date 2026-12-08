"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function GroupSchedulingSetting({ initialEnabled }: { initialEnabled: boolean }) {
  const t = useTranslations("privilegedUsers.groupScheduling");
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);

  async function update(nextEnabled: boolean) {
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/admin/settings/group-scheduling", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!response.ok) throw new Error("Group scheduling setting failed to save");
      setEnabled(nextEnabled);
      setFeedback("saved");
      router.refresh();
    } catch {
      setFeedback("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="z-card mt-4 space-y-3 rounded-xl p-4" aria-labelledby="academy-settings-heading">
      <h2 id="academy-settings-heading" className="text-title-md font-bold text-primary">{t("title")}</h2>
      <label className="flex w-fit items-center gap-3 text-body-md font-semibold text-on-surface">
        <input
          type="checkbox"
          role="switch"
          className="h-5 w-5 accent-primary disabled:opacity-50"
          checked={enabled}
          disabled={saving}
          aria-describedby="group-scheduling-help"
          onChange={(event) => void update(event.currentTarget.checked)}
        />
        {t("label")}
      </label>
      <p id="group-scheduling-help" className="text-body-sm text-on-surface-variant">{t("hint")}</p>
      <p role="status" className="text-body-sm text-on-surface-variant">{saving ? t("saving") : feedback ? t(feedback) : null}</p>
    </section>
  );
}
