/**
 * Converts a user-entered major currency amount to integer minor units without
 * floating-point rounding. Supported payroll currencies use two decimal places.
 */
export function parseMajorAmountToMinor(value: string): number | null {
  const normalized = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;

  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}
