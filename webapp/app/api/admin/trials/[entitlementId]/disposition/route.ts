import { NextResponse } from "next/server";
import { requireApiRoles } from "../../../../../../lib/dal";
import { prisma } from "../../../../../../lib/prisma";
import { disposeNoShowTrial, TrialDispositionError } from "../../../../../../lib/trials/disposition";
import { trialDispositionSchema } from "../../../../../../lib/validation/trial";
import { isUuidParam, requireSameOrigin, errorResponse } from "../../../../../../lib/request";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ entitlementId: string }> }) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;
  const { entitlementId } = await params;
  if (!isUuidParam(entitlementId)) return errorResponse(400, "VALIDATION_ERROR", "Invalid trial entitlement identifier.");
  const parsed = trialDispositionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid trial disposition.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  if (parsed.data.action === "GRANT_ADDITIONAL" && user.role !== "ADMIN") {
    return errorResponse(403, "FORBIDDEN", "Only an Admin can authorize an additional trial opportunity.");
  }
  try {
    const result = await prisma.$transaction((tx) => disposeNoShowTrial(tx, {
      academyId: user.academyId,
      entitlementId,
      actorId: user.id,
      action: parsed.data.action,
      reason: parsed.data.reason,
    }));
    return NextResponse.json({ data: result }, { status: 200 });
  } catch (cause) {
    if (cause instanceof TrialDispositionError) {
      return errorResponse(cause.code === "TRIAL_ENTITLEMENT_NOT_FOUND" ? 404 : 400, cause.code, cause.message);
    }
    throw cause;
  }
}
