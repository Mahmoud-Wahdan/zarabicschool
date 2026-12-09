import "server-only";

import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../prisma";
import { isValidTimeZone } from "../validation/time-zone";

/**
 * AcademySettings key of the Admin-set academy time zone (Batch 5 B5-02, owner Q5): the zone in which
 * academy-wide calendar rules such as the one-month reschedule window are counted.
 */
export const ACADEMY_TIMEZONE_SETTING_KEY = "academy_timezone";
/** Used until an Admin chooses a zone; the same default as user accounts (`users.timezone`). */
export const DEFAULT_ACADEMY_TIMEZONE = "Africa/Cairo";

type SettingsClient = Pick<Prisma.TransactionClient, "academySetting">;

/** The academy's time zone; the default when unset or invalid. */
export async function getAcademyTimeZone(academyId: string, client: SettingsClient = prisma): Promise<string> {
  const row = await client.academySetting.findUnique({
    where: { academyId_key: { academyId, key: ACADEMY_TIMEZONE_SETTING_KEY } },
    select: { value: true },
  });
  return typeof row?.value === "string" && isValidTimeZone(row.value) ? row.value : DEFAULT_ACADEMY_TIMEZONE;
}
