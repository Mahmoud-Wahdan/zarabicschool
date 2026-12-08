"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { signOut } from "next-auth/react";

/** Account page: end every session of this account, this device included (owner 2026-12-06 §6). */
export default function SignOutEverywhere() {
  const t = useTranslations("account.security");
  const locale = useLocale();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function revoke() {
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/sessions/revoke-all", { method: "POST" }).catch(() => null);
    if (!response?.ok) {
      setPending(false);
      setError(t("failed"));
      return;
    }
    await signOut({ callbackUrl: `/${locale}/login` });
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h2 className="text-title-md font-semibold text-on-surface">{t("title")}</h2>
        <p className="mt-1 max-w-prose text-body-sm text-on-surface-variant">{t("description")}</p>
      </div>
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("title")}>
          <p className="w-full text-body-sm font-semibold text-on-surface">{t("confirm")}</p>
          <button type="button" className="btn btn-primary" onClick={revoke} disabled={pending} aria-busy={pending}>
            {pending ? t("pending") : t("confirmAction")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setConfirming(false)} disabled={pending}>
            {t("cancel")}
          </button>
        </div>
      ) : (
        <div>
          <button type="button" className="btn btn-outline" onClick={() => setConfirming(true)}>
            {t("action")}
          </button>
        </div>
      )}
      {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
    </div>
  );
}
