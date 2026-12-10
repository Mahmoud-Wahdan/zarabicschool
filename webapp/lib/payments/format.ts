/** Arabic shows the Arabic currency sign ("ج.م."), English the short one ("E£"), both with Latin digits (owner, 2026-12-10). */
export function formatMoney(amountMinor: bigint | number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    style: "currency",
    currency,
    currencyDisplay: locale === "ar" ? "symbol" : "narrowSymbol",
  }).format(Number(amountMinor) / 100);
}
