"use client";

import { useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";

/**
 * Step-up re-authentication on the client (Batch 5 B5-17, owner Q13). `fetchWithStepUp` sends the request;
 * when the server answers 403 STEP_UP_REQUIRED it asks for the password in a modal dialog, confirms it at
 * /api/me/step-up (5-minute proof, set as an httpOnly cookie) and retries the original request once.
 * The password is sent only to the confirmation endpoint and never kept in state after submit.
 */
export function useStepUp() {
  const t = useTranslations("stepUp");
  const ids = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((password: string | null) => void) | null>(null);
  const [error, setError] = useState("");

  function askPassword(): Promise<string | null> {
    setError("");
    dialogRef.current?.showModal();
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }

  function close(password: string | null) {
    dialogRef.current?.close();
    resolver.current?.(password);
    resolver.current = null;
  }

  async function fetchWithStepUp(url: string, init: RequestInit): Promise<Response> {
    const response = await fetch(url, init);
    if (response.status !== 403) return response;
    const payload = await response.clone().json().catch(() => null);
    if (payload?.error?.code !== "STEP_UP_REQUIRED") return response;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const password = await askPassword();
      if (password === null) return response;
      const confirmed = await fetch("/api/me/step-up", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      if (confirmed.ok) return fetch(url, init);
      const body = await confirmed.json().catch(() => null);
      setError(body?.error?.code === "RATE_LIMITED" ? t("rateLimited") : t("invalid"));
      if (body?.error?.code === "RATE_LIMITED") return response;
    }
    return response;
  }

  const dialog = (
    <dialog ref={dialogRef} aria-labelledby={`${ids}-title`} className="z-card rounded-xl p-5 backdrop:bg-black/40" onCancel={() => close(null)}>
      <form
        className="flex w-80 max-w-full flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const field = event.currentTarget.elements.namedItem("password") as HTMLInputElement;
          const value = field.value;
          field.value = "";
          close(value);
        }}
      >
        <h2 id={`${ids}-title`} className="text-title-md font-bold text-primary">{t("title")}</h2>
        <p className="text-body-sm text-on-surface-variant">{t("hint")}</p>
        <label className="flex flex-col gap-1 text-label-md font-semibold text-primary">
          {t("password")}
          <input name="password" type="password" autoComplete="current-password" required className="z-input" />
        </label>
        {error ? <p role="alert" className="text-body-sm text-error">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button className="cta-primary rounded-lg px-3 py-1.5 text-label-md">{t("confirm")}</button>
          <button type="button" onClick={() => close(null)} className="rounded-lg border border-outline-variant px-3 py-1.5 text-label-md">{t("cancel")}</button>
        </div>
      </form>
    </dialog>
  );

  return { dialog, fetchWithStepUp };
}
