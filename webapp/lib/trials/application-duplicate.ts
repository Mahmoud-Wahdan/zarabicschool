import { isDeepStrictEqual } from "node:util";

function normalizeDetails(value: unknown): unknown {
  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value.map(normalizeDetails);
  }

  if (
    value &&
    typeof value === "object"
  ) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(
          ([key, entry]) =>
            key !== "honeypot" &&
            entry !== undefined,
        )
        .map(([key, entry]) => [
          key,
          normalizeDetails(entry),
        ]),
    );
  }

  return value;
}

export function isDuplicateApplication(
  existingDetails: unknown,
  incomingDetails: unknown,
): boolean {
  return isDeepStrictEqual(
    normalizeDetails(existingDetails),
    normalizeDetails(incomingDetails),
  );
}