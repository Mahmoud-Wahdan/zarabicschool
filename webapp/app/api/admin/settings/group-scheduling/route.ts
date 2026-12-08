import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRole } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";
import { GROUP_SCHEDULING_SETTING_KEY } from "../../../../../lib/sessions/group-scheduling";

const bodySchema = z.object({ enabled: z.boolean() });

export async function PUT(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRole("ADMIN");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Expected a boolean group scheduling setting.");

  const { enabled } = parsed.data;
  const academyId = user.academyId;
  const key = GROUP_SCHEDULING_SETTING_KEY;
  await prisma.academySetting.upsert({
    where: { academyId_key: { academyId, key } },
    create: { academyId, key, value: enabled },
    update: { value: enabled },
  });
  return NextResponse.json({ data: { enabled } });
}
