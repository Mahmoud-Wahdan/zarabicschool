import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRole } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";
import { GROUP_SCHEDULING_SETTING_KEY, countActiveGroupBookings } from "../../../../../lib/sessions/group-scheduling";

/**
 * Batch 5 D5: the academy's group scheduling switch (Admin only). Turning it off never cancels, deletes,
 * re-credits or re-settles anything. When upcoming group bookings exist, the Admin must say explicitly what
 * happens to them: KEEP (they continue as booked; the Admin may still cancel or convert any of them through
 * the normal session workflows). Without that choice the request is refused with the counts.
 */
const bodySchema = z.object({ enabled: z.boolean(), existingBookings: z.enum(["KEEP"]).optional() });

export async function PUT(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("ADMIN");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Expected a boolean group scheduling setting.");

  const { enabled, existingBookings } = parsed.data;
  const academyId = user.academyId;
  if (!enabled && !existingBookings) {
    const counts = await countActiveGroupBookings(academyId);
    if (counts.upcomingSessions > 0 || counts.activeSeries > 0) {
      return NextResponse.json(
        { error: { code: "GROUP_BOOKINGS_DECISION_REQUIRED", message: "Choose what happens to existing group bookings.", ...counts } },
        { status: 409 },
      );
    }
  }
  const key = GROUP_SCHEDULING_SETTING_KEY;
  await prisma.academySetting.upsert({
    where: { academyId_key: { academyId, key } },
    create: { academyId, key, value: enabled },
    update: { value: enabled },
  });
  return NextResponse.json({ data: { enabled, existingBookings: existingBookings ?? null } });
}
