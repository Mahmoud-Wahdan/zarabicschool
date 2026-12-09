/**
 * @jest-environment jsdom
 */
/**
 * Batch 5 B5-28 (R61): API errors are shown in the reader's language. A known code is translated; an unknown
 * code falls back to the caller's localized text, and Arabic readers never see the server's English message.
 */
import { renderHook } from "@testing-library/react";

import { useApiError } from "../app/_components/ui/use-api-error";

let locale = "ar";
const known: Record<string, string> = { RATE_LIMITED: "محاولات كثيرة جدًا. حاول لاحقًا." };
jest.mock("next-intl", () => ({
  useLocale: () => locale,
  useTranslations: () => Object.assign((key: string) => known[key], { has: (key: string) => key in known }),
}));

test("a known code is translated", () => {
  const { result } = renderHook(() => useApiError());
  expect(result.current({ error: { code: "RATE_LIMITED", message: "Too many attempts." } }, "fallback")).toBe(known.RATE_LIMITED);
});

test("Arabic readers get the localized fallback, never the server's English text", () => {
  locale = "ar";
  const { result } = renderHook(() => useApiError());
  expect(result.current({ error: { code: "SOMETHING_NEW", message: "Raw English text" } }, "تعذّر الحفظ")).toBe("تعذّر الحفظ");
});

test("English readers may see the server's English message for an unmapped code", () => {
  locale = "en";
  const { result } = renderHook(() => useApiError());
  expect(result.current({ error: { code: "SOMETHING_NEW", message: "Specific detail" } }, "Could not save")).toBe("Specific detail");
  expect(result.current(null, "Could not save")).toBe("Could not save");
});
