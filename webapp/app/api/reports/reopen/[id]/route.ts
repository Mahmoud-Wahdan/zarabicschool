import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRoles } from "../../../../../lib/dal";
import { decideReportReopening, ReopeningError } from "../../../../../lib/reports/reopening";
import { isUuidParam, requireSameOrigin } from "../../../../../lib/request";

/** Batch 5 B5-07 (Q6, A8): Admin or Supervisor approves (7 more days) or declines a reopening request. */
const bodySchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(1000).optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { id } = await params;
  if (!isUuidParam(id)) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Reopening request not found." } }, { status: 404 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid decision." } }, { status: 400 });
  try {
    const result = await decideReportReopening({ id: user.id, role: user.role, academyId: user.academyId }, { reopeningId: id, ...parsed.data });
    return NextResponse.json({ data: result });
  } catch (cause) {
    if (cause instanceof ReopeningError) return NextResponse.json({ error: { code: cause.code, message: cause.message } }, { status: cause.status });
    throw cause;
  }
}
