import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../lib/dal";
import { InquiryError, openEarningsInquiry } from "../../../../lib/payroll/inquiries";
import { errorResponse, requireSameOrigin } from "../../../../lib/request";

/** Batch 5 B5-23 (owner Q15): a teacher opens an inquiry about one of their earnings entries. Supervisors: no access. */
const bodySchema = z.object({ payrollLedgerId: z.guid(), message: z.string().trim().min(2).max(2000) });

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["TEACHER"]);
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Choose an entry and write a message.");
  try {
    const inquiry = await openEarningsInquiry({ id: user.id, role: user.role, academyId: user.academyId }, parsed.data);
    return NextResponse.json({ data: inquiry }, { status: 201 });
  } catch (cause) {
    if (cause instanceof InquiryError) return errorResponse(cause.status, cause.code, cause.message);
    if ((cause as { code?: string })?.code === "P2002") return errorResponse(409, "ALREADY_OPEN", "An inquiry about this entry is already open.");
    throw cause;
  }
}
