import { prisma } from "../prisma";

export async function getPendingSessionChangeRequestCount(academyId: string): Promise<number> {
  return prisma.sessionChangeRequest.count({
    where: { academyId, status: "PENDING" },
  });
}
