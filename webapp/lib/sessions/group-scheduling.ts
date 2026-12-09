import "server-only";

import { prisma } from "../prisma";

export const GROUP_SCHEDULING_SETTING_KEY = "show_group_scheduling";

export async function getShowGroupScheduling(academyId: string): Promise<boolean> {
  const setting = await prisma.academySetting.findUnique({
    where: { academyId_key: { academyId, key: GROUP_SCHEDULING_SETTING_KEY } },
    select: { value: true },
  });
  return setting?.value === true;
}

/**
 * Batch 5 D5 (owner final directive): group scheduling is a per-academy feature. While it is off, no new
 * group session, group series or group enrollment is created through the API (not only hidden in the UI).
 * Existing group bookings are untouched: they keep running until the Admin cancels or converts them
 * through the normal session workflows.
 */
export async function groupSchedulingBlocked(academyId: string, sessionType: string): Promise<boolean> {
  return sessionType === "GROUP" && !(await getShowGroupScheduling(academyId));
}

export const GROUP_SCHEDULING_DISABLED = {
  error: { code: "GROUP_SCHEDULING_DISABLED", message: "Group scheduling is turned off for this academy." },
} as const;

/** Upcoming SCHEDULED group sessions and running group series: what the Admin decides about when turning group scheduling off. */
export async function countActiveGroupBookings(academyId: string, now = new Date()): Promise<{ upcomingSessions: number; activeSeries: number }> {
  const [upcomingSessions, activeSeries] = await Promise.all([
    prisma.session.count({ where: { academyId, sessionType: "GROUP", status: "SCHEDULED", scheduledStart: { gt: now } } }),
    prisma.recurrenceSeries.count({ where: { academyId, sessionType: "GROUP", status: { in: ["ACTIVE", "PAUSED"] } } }),
  ]);
  return { upcomingSessions, activeSeries };
}
