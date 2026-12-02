import { NextResponse } from "next/server";
import { requireApiRoles } from "../../../../../../lib/dal";
import { prisma } from "../../../../../../lib/prisma";
import { isUuidParam, requireSameOrigin, errorResponse } from "../../../../../../lib/request";
import { z } from "zod";
import { declineTrialBookingRequest, TrialRequestError } from "../../../../../../lib/trials/requests";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ requestId: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { requestId } = await params;
  if (!isUuidParam(requestId)) return errorResponse(400, "VALIDATION_ERROR", "Invalid trial request identifier.");
  const parsed = z.object({ action: z.literal("DECLINE"), decisionReason: z.string().trim().min(1).max(1000) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid review decision.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  let result;
  try {
    result = await prisma.$transaction((tx) => declineTrialBookingRequest(tx, {
      requestId,
      academyId: user.academyId,
      actorId: user.id,
      decisionReason: parsed.data.decisionReason,
    }));
  } catch (cause) {
    if (cause instanceof TrialRequestError) {
      return errorResponse(
        cause.code === "TRIAL_REQUEST_NOT_PENDING" ? 409
          : cause.code === "TRIAL_REQUEST_REASON_REQUIRED" ? 400
            : 404,
        cause.code,
        cause.message,
      );
    }
    throw cause;
  }
  return NextResponse.json({ data: result });
}
