import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../../lib/dal";
import { actOnEarningsInquiry, InquiryError } from "../../../../../lib/payroll/inquiries";
import { errorResponse, isUuidParam, requireSameOrigin } from "../../../../../lib/request";

/** Batch 5 B5-23 (owner Q15): teacher replies; Admin responds or closes. Never changes earnings. Supervisors: no access. */
const bodySchema = z.object({ action: z.enum(["REPLY", "RESPOND", "CLOSE"]), message: z.string().trim().max(2000).optional() });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["TEACHER", "ADMIN"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return errorResponse(404, "NOT_FOUND", "Inquiry not found.");
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Invalid action.");
  try {
    const result = await actOnEarningsInquiry({ id: user.id, role: user.role, academyId: user.academyId }, { inquiryId: id, ...parsed.data });
    return NextResponse.json({ data: result });
  } catch (cause) {
    if (cause instanceof InquiryError) return errorResponse(cause.status, cause.code, cause.message);
    throw cause;
  }
}
