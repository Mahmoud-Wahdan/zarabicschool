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
