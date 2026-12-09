import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRole } from "../../../../lib/dal";
import { ReopeningError, requestReportReopening } from "../../../../lib/reports/reopening";
import { requireSameOrigin } from "../../../../lib/request";

/** Batch 5 B5-07 (A8): the assigned teacher asks to submit a session report after its 7-day window. */
const bodySchema = z.object({
  sessionId: z.guid(),
  studentId: z.guid(),
  reason: z.string().trim().min(5).max(1000),
});

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("TEACHER");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "A reason of 5–1000 characters is required." } }, { status: 400 });
  }
  try {
    const row = await requestReportReopening({ userId: user.id, academyId: user.academyId }, parsed.data);
    return NextResponse.json({ data: row }, { status: 201 });
  } catch (cause) {
    if (cause instanceof ReopeningError) return NextResponse.json({ error: { code: cause.code, message: cause.message } }, { status: cause.status });
    // The one-pending unique index is the backstop for a double submit.
    if ((cause as { code?: string })?.code === "P2002") {
      return NextResponse.json({ error: { code: "ALREADY_REQUESTED", message: "A reopening request is already waiting for review." } }, { status: 409 });
    }
    throw cause;
  }
}
