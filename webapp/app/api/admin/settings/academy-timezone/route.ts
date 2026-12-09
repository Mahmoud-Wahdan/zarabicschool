import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRole } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";
import { ACADEMY_TIMEZONE_SETTING_KEY, getAcademyTimeZone } from "../../../../../lib/scheduling/academy-timezone";
import { isValidTimeZone } from "../../../../../lib/validation/time-zone";

/**
 * Academy time zone (Batch 5 B5-02, owner Q5): the zone the one-month reschedule window is counted in.
 * GET/PUT — ADMIN only (system settings are not a Supervisor permission, CONTEXT §4).
 */
const bodySchema = z.object({
  timeZone: z.string().trim().min(1).max(80).refine(isValidTimeZone, "A valid IANA time zone is required."),
});

export async function GET() {
  const { user, error } = await requireApiRole("ADMIN");
  if (error) return error;
  return NextResponse.json({ data: { timeZone: await getAcademyTimeZone(user.academyId) } });
}

export async function PUT(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("ADMIN");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return errorResponse(400, "VALIDATION_ERROR", "Invalid academy time zone.", parsed.error.flatten().fieldErrors);
  }
  const { timeZone } = parsed.data;
  await prisma.academySetting.upsert({
    where: { academyId_key: { academyId: user.academyId, key: ACADEMY_TIMEZONE_SETTING_KEY } },
    create: { academyId: user.academyId, key: ACADEMY_TIMEZONE_SETTING_KEY, value: timeZone },
    update: { value: timeZone },
  });
  return NextResponse.json({ data: { timeZone } });
}
