import { NextResponse } from "next/server";
import { z } from "zod";

import { requireApiRole } from "../../../../../lib/dal";
import { clearGatewayRestriction } from "../../../../../lib/messaging/gateway-monitor";
import { errorResponse, requireSameOrigin } from "../../../../../lib/request";

/**
 * POST /api/admin/whatsapp/gateway — ADMIN only (Batch 6, D5).
 * `{ action: "resume" }` lifts the pause set when WAHA reported an account restriction;
 * held jobs then go out on the next worker tick under the normal rules. The session
 * itself is never touched from here (start/QR stay in the secured WAHA dashboard).
 */
const bodySchema = z.object({ action: z.literal("resume") });

export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { error } = await requireApiRole("ADMIN");
  if (error) return error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return errorResponse(400, "VALIDATION_ERROR", "Unknown action.");
  await clearGatewayRestriction();
  return NextResponse.json({ data: { resumed: true } });
}
