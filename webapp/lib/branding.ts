import "server-only";

import { prisma } from "./prisma";
import { siteConfig } from "./site-config";

/**
 * Batch 5 B5-31 (tenant branding accessor): the academy-specific brand name, read from the academy's own
 * `academy_settings` row ("branding" → { brandName }) and falling back to the platform default, so the
 * current academy looks exactly as before while another tenant can carry its own name in messages.
 * Cached per academy id (never across academies) for a few minutes; the worker calls it once per message.
 */
export const BRANDING_SETTING_KEY = "branding";
/** The WhatsApp header used before this accessor existed (kept byte-for-byte for the current academy). */
export const DEFAULT_MESSAGE_BRAND = "ZarabicSchool";
const TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { brandName: string | null; at: number }>();

async function configuredBrandName(academyId: string): Promise<string | null> {
  const hit = cache.get(academyId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.brandName;
  const row = await prisma.academySetting.findUnique({
    where: { academyId_key: { academyId, key: BRANDING_SETTING_KEY } },
    select: { value: true },
  });
  const value = row?.value as { brandName?: unknown } | null | undefined;
  const brandName = typeof value?.brandName === "string" && value.brandName.trim() ? value.brandName.trim().slice(0, 60) : null;
  cache.set(academyId, { brandName, at: Date.now() });
  return brandName;
}

/** Brand name for outbound messages (WhatsApp header). */
export async function getAcademyMessageBrand(academyId: string): Promise<string> {
  return (await configuredBrandName(academyId)) ?? DEFAULT_MESSAGE_BRAND;
}

/** Brand name for page titles and in-app copy. */
export async function getAcademyDisplayBrand(academyId: string): Promise<string> {
  return (await configuredBrandName(academyId)) ?? siteConfig.brandName;
}
