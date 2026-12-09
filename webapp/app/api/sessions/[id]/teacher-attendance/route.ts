import { NextResponse } from "next/server";
import { z } from "zod";

import { CorrectionError, setTeacherAttendance } from "../../../../../lib/attendance/correction";
import { requireApiRoles } from "../../../../../lib/dal";
import { isUuidParam, requireSameOrigin } from "../../../../../lib/request";

/**
 * Batch 5 B5-03 (A3): record the teacher's attendance for an ended session. ABSENT makes it MISSED and keeps
 * the students' entitlement for a makeup. Admin and Supervisor; the response carries no amounts.
 */
const bodySchema = z.object({
  status: z.enum(["PRESENT", "ABSENT"]),
  reason: z.string().trim().min(5).max(1000),
});

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id: sessionId } = await params;
  if (!isUuidParam(sessionId)) return errorResponse("NOT_FOUND", "Session not found.", 404);
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse("VALIDATION_ERROR", "A status and a reason of 5–1000 characters are required.", 400);
  try {
    const effect = await setTeacherAttendance(
      { id: user.id, role: user.role, academyId: user.academyId },
      { sessionId, status: parsed.data.status, reason: parsed.data.reason },
    );
    return NextResponse.json({ data: { effect } });
  } catch (cause) {
    if (cause instanceof CorrectionError) return errorResponse(cause.code, cause.message, cause.status);
    throw cause;
  }
}
