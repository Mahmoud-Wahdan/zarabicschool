import { NextResponse } from "next/server";
import { z } from "zod";

import { CorrectionError, correctStudentAttendance } from "../../../../../../../lib/attendance/correction";
import { requireApiRoles } from "../../../../../../../lib/dal";
import { isUuidParam, requireSameOrigin } from "../../../../../../../lib/request";

/**
 * Batch 5 B5-03 (A9): correct a student's settled attendance. Admin and Supervisor; the effects follow the
 * approved rules in lib/attendance/correction.ts and the response carries no amounts.
 */
const bodySchema = z.object({
  outcome: z.enum(["ATTENDED", "STUDENT_ABSENT"]),
  reason: z.string().trim().min(5).max(1000),
});

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string; studentId: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id: sessionId, studentId } = await params;
  if (!isUuidParam(sessionId) || !isUuidParam(studentId)) return errorResponse("NOT_FOUND", "Session not found.", 404);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("VALIDATION_ERROR", "An outcome and a reason of 5–1000 characters are required.", 400);
  try {
    const effect = await correctStudentAttendance(
      { id: user.id, role: user.role, academyId: user.academyId },
      { sessionId, studentId, outcome: parsed.data.outcome, reason: parsed.data.reason },
    );
    return NextResponse.json({ data: { effect } });
  } catch (cause) {
    if (cause instanceof CorrectionError) return errorResponse(cause.code, cause.message, cause.status);
    throw cause;
  }
}
