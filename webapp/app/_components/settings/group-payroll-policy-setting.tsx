"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { useRouter } from "../../../i18n/navigation";
import { useStepUp } from "../auth/step-up";

const POLICIES = ["ALL_ATTENDED", "FULL_IF_ANY_ATTENDED", "PROPORTIONAL", "MANUAL_REVIEW"] as const;
type Policy = (typeof POLICIES)[number];

/**
 * Batch 5 D5: how a group session's teacher is paid. Admin only; saving asks for the password (financial
 * policy). Applies to group pay decided from now on; existing payroll entries never change.
 */
export default function GroupPayrollPolicySetting({ initialPolicy }: { initialPolicy: Policy }) {
  const t = useTranslations("academySettings.groupPayroll");
  const router = useRouter();
  const { dialog: stepUpDialog, fetchWithStepUp } = useStepUp();
  const [policy, setPolicy] = useState<Policy>(initialPolicy);
  const [saved, setSaved] = useState<Policy>(initialPolicy);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetchWithStepUp("/api/admin/settings/group-payroll-policy", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ policy }),
      });
      if (!response.ok) throw new Error("Group payroll policy failed to save");
      setSaved(policy);
      setFeedback("saved");
      router.refresh();
    } catch {
      setFeedback("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="z-card space-y-3 rounded-xl p-4" aria-labelledby="group-payroll-heading">
      <h2 id="group-payroll-heading" className="text-title-md font-bold text-primary">{t("title")}</h2>
      <p className="text-body-sm text-on-surface-variant">{t("hint")}</p>
      <form onSubmit={save} className="space-y-3">
        <fieldset className="space-y-2">
          <legend className="sr-only">{t("title")}</legend>
          {POLICIES.map((option) => (
            <label key={option} className="flex items-start gap-3 rounded-lg border border-outline-variant p-3 has-[:checked]:border-primary">
              <input
                type="radio"
                name="group-payroll-policy"
                value={option}
                checked={policy === option}
                onChange={() => setPolicy(option)}
                className="mt-1 h-4 w-4 accent-primary"
              />
              <span>
                <span className="block font-semibold text-on-surface">
                  {t(`options.${option}.label`)}
                  {option === "ALL_ATTENDED" ? <span className="ms-2 text-label-sm font-normal text-on-surface-variant">{t("default")}</span> : null}
                </span>
                <span className="block text-body-sm text-on-surface-variant">{t(`options.${option}.description`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-body-sm text-on-surface-variant">{t("forwardOnly")}</p>
        <button type="submit" disabled={saving || policy === saved} className="btn btn-primary disabled:opacity-50">
          {saving ? t("saving") : t("save")}
        </button>
      </form>
      <p role="status" className="text-body-sm text-on-surface-variant">{feedback ? t(feedback) : null}</p>
      {stepUpDialog}
    </section>
  );
}
