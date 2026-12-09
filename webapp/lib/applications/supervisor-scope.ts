import "server-only";

import { prisma } from "../prisma";
import { errorResponse } from "../request";

/**
 * Batch 5 B5-15 (owner Q11): a Supervisor may approve or reject Student and Guardian applications; on Teacher
 * applications the Supervisor reviews and recommends only — hiring and compensation stay with the Admin.
 * Returns an error response when the caller may not decide this application, or null when allowed.
 */
export async function supervisorDecisionGuard(user: { role: string; academyId: string }, applicationId: string) {
  if (user.role === "ADMIN") return null;
  const application = await prisma.application.findFirst({
    where: { id: applicationId, academyId: user.academyId },
    select: { applicationType: true },
  });
  if (!application) return errorResponse(404, "APPLICATION_NOT_FOUND", "Application not found.");
  if (application.applicationType === "TEACHER") {
    return errorResponse(403, "ADMIN_DECIDES_TEACHERS", "Teacher applications are decided by the Admin. Add your recommendation instead.");
  }
  return null;
}
