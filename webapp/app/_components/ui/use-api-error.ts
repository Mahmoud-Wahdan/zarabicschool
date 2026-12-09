"use client";

import { useCallback } from "react";
import { useLocale, useTranslations } from "next-intl";

/**
 * Batch 5 B5-28 (R61): the user-facing text for a failed API call. A known error code is shown in the
 * reader's language (messages `apiErrors.<CODE>`); otherwise the caller's localized fallback. The server's
 * own English message is shown only to English readers, never to Arabic readers.
 */
export function useApiError() {
  const t = useTranslations("apiErrors");
  const locale = useLocale();
  // Stable across renders, so callers may list it in effect dependencies.
  return useCallback(function apiError(payload: unknown, fallback: string): string {
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null | undefined)?.error;
    const code = typeof error?.code === "string" ? error.code : null;
    if (code && t.has(code)) return t(code);
    if (locale === "en" && typeof error?.message === "string" && error.message.trim()) return error.message;
    return fallback;
  }, [t, locale]);
}
