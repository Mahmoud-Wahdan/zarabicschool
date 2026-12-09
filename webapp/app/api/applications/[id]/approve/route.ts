import { NextResponse } from "next/server";

import { requireApiRoles } from "../../../../../lib/dal";
import { getMessagingProvider } from "../../../../../lib/messaging/provider";
import { prisma } from "../../../../../lib/prisma";
import {
  approveApplication,
  ProvisioningError,
} from "../../../../../lib/provisioning";
import { errorResponse, isSameOrigin, isUuidParam } from "../../../../../lib/request";
import { approveApplicationSchema } from "../../../../../lib/validation/approve";
import { supervisorDecisionGuard } from "../../../../../lib/applications/supervisor-scope";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request.headers)) {
    return errorResponse(403, "ORIGIN_NOT_ALLOWED", "Request origin is not allowed.");
  }

  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR"]);
  if (error) return error;

  const { id } = await params;
  if (!isUuidParam(id)) return errorResponse(400, "VALIDATION_ERROR", "Invalid identifier.");
  // Batch 5 B5-15 (Q11): Supervisors decide Student and Guardian applications, never Teacher ones.
  const scopeError = await supervisorDecisionGuard(user, id);
  if (scopeError) return scopeError;

  let raw: unknown;
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength === 0) {
    raw = {};
  } else {
    try {
      raw = await request.json();
    } catch {
      return errorResponse(400, "INVALID_JSON", "The request body must be valid JSON.");
    }
  }

  const parsed = approveApplicationSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[]>;
    return errorResponse(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", fieldErrors);
  }

  const body = parsed.data;

  let accounts;
  try {
    accounts = await approveApplication({
      applicationId: id,
      adminId: user.id,
      academyId: user.academyId,
      relationship: body.relationship,
      existingGuardianId: body.existingGuardianId,
      createGuardian: body.createGuardian
        ? {
            full_name: body.createGuardian.full_name,
            phone_whatsapp: body.createGuardian.phone_whatsapp,
            relationship: body.createGuardian.relationship,
          }
        : undefined,
      accounts: body.accounts,
      teachers: body.teachers,
    });
  } catch (e) {
    if (e instanceof ProvisioningError) {
      return errorResponse(e.status, e.code, e.message, e.fieldErrors);
    }
    throw e;
  }

  // Academy display name for the credentials message (never a hardcoded brand).
  const academyName = await prisma.academy
    .findUnique({ where: { id: user.academyId }, select: { name: true } })
    .then((academy) => academy?.name)
    .catch(() => undefined);

for (const account of accounts) {
  try {
    const recipientUser = await prisma.user.findFirst({
      where: {
        id: account.userId,
        academyId: user.academyId,
      },
      select: {
        displayName: true,
        preferredLanguage: true,
        role: true,
      },
    });

    const provider = getMessagingProvider();

    const result = await provider.sendCredentials(
      {
        userId: account.userId,
        phone: account.deliveryPhone,
        displayName: recipientUser?.displayName ?? account.displayName,
        preferredLanguage: recipientUser?.preferredLanguage,
        role: recipientUser?.role,
      },
      {
        username: account.username,
        tempPassword: account.tempPassword,
        academyName,
      },
    );
      if (!result.ok) {
        // Redacted failure row so Admin can retry when WhatsApp is connected
        // (the job table doubles as the NotificationLog). Never stores the
        // password. A dedup-key collision (repeated failure for the same
        // account+key) refreshes the existing row instead of being lost.
        const failureData = {
          status: "FAILED" as const,
          lastError: result.error ?? "Messaging provider failed.",
        };
        try {
          await prisma.notificationJob.create({
            data: {
              academyId: user.academyId,
              recipientUserId: account.userId,
              kind: "CREDENTIALS",
              dedupKey: `CREDENTIALS:${account.userId}:${account.key}`,
              scheduledFor: new Date(),
              ...failureData,
            },
            select: { id: true },
          });
        } catch {
          await prisma.notificationJob.updateMany({
            where: { dedupKey: `CREDENTIALS:${account.userId}:${account.key}` },
            data: failureData,
          });
        }
      }
    } catch {
      // Delivery failure must not roll back the approval nor reveal passwords.
    }
  }

  const response = NextResponse.json(
    {
      accounts: accounts.map((account) => ({
        key: account.key,
        userId: account.userId,
        role: account.role,
        username: account.username,
        displayName: account.displayName,
        tempPassword: account.tempPassword,
      })),
    },
    { status: 201 }
  );
  response.headers.set("Cache-Control", "no-store");
  return response;
}
