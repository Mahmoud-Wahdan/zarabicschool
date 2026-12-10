/**
 * Money display (teacher audit T-113, owner 2026-12-10): one format per language. Arabic
 * shows Latin digits with the Arabic pound sign "ج.م."; English keeps "E£". Amounts are
 * minor units and are never converted between currencies.
 */
import { formatMoney } from "../lib/payments/format";

// Intl adds bidi marks and a no-break space around the sign; compare the visible text.
const strip = (value: string) => value.replace(/[‎‏]/g, "").replace(/ /g, " ");

describe("formatMoney", () => {
  test("Arabic uses Latin digits and the Arabic currency symbol", () => {
    expect(strip(formatMoney(57500, "EGP", "ar"))).toBe("575.00 ج.م.");
    expect(strip(formatMoney(-30000, "EGP", "ar"))).toBe("-300.00 ج.م.");
  });

  test("English keeps the short symbol", () => {
    expect(formatMoney(57500, "EGP", "en")).toBe("E£575.00");
    expect(formatMoney(57500, "USD", "en")).toBe("$575.00");
  });
});
