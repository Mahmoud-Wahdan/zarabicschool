import "server-only";

import { prisma } from "../prisma";

/**
 * Teacher earnings inquiries (Batch 5 B5-23, owner Q15). A teacher opens an inquiry from one of their earnings
 * entries; the Admin responds and closes it; every step is an append-only event. An inquiry NEVER changes
 * earnings or triggers settlement (a correction stays a separate Admin adjustment with its own step-up).
 * Supervisors have no access (route role checks). Notifications carry ids only, never amounts.
 */
export class InquiryError extends Error {
  constructor(readonly code: string, message: string, readonly status: number) {
    super(message);
    this.name = "InquiryError";
  }
}

type Actor = { id: string; role: string; academyId: string };

export async function openEarningsInquiry(actor: Actor, input: { payrollLedgerId: string; message: string }) {
  if (actor.role !== "TEACHER") throw new InquiryError("FORBIDDEN", "Only the teacher can open an inquiry about their earnings.", 403);
  return prisma.$transaction(async (tx) => {
    const entry = await tx.payrollLedger.findFirst({
      where: { id: input.payrollLedgerId, academyId: actor.academyId, teacher: { userId: actor.id } },
      select: { id: true, teacherId: true },
    });
    if (!entry) throw new InquiryError("NOT_FOUND", "Earnings entry not found.", 404);
    const open = await tx.earningsInquiry.findFirst({ where: { payrollLedgerId: entry.id, status: { not: "CLOSED" } }, select: { id: true } });
    if (open) throw new InquiryError("ALREADY_OPEN", "An inquiry about this entry is already open.", 409);
    const inquiry = await tx.earningsInquiry.create({
      data: { academyId: actor.academyId, teacherId: entry.teacherId, payrollLedgerId: entry.id },
      select: { id: true, status: true },
    });
    await tx.earningsInquiryEvent.create({
      data: { academyId: actor.academyId, inquiryId: inquiry.id, eventType: "OPENED", actorUserId: actor.id, actorRole: "TEACHER", message: input.message.trim() },
    });
    const admins = await tx.user.findMany({ where: { academyId: actor.academyId, role: "ADMIN", isActive: true }, select: { id: true } });
    if (admins.length) {
      await tx.notificationJob.createMany({
        data: admins.map((admin) => ({
          academyId: actor.academyId,
          sessionId: null,
          recipientUserId: admin.id,
          kind: "EARNINGS_INQUIRY_OPENED",
          dedupKey: `EARNINGS_INQUIRY_OPENED:${inquiry.id}:${admin.id}`,
          scheduledFor: new Date(),
          payload: { inquiryId: inquiry.id },
        })),
        skipDuplicates: true,
      });
    }
    return inquiry;
  });
}

/** Teacher REPLY on their own open inquiry; Admin RESPOND or CLOSE. */
export async function actOnEarningsInquiry(actor: Actor, input: { inquiryId: string; action: "REPLY" | "RESPOND" | "CLOSE"; message?: string }) {
  const isAdmin = actor.role === "ADMIN";
  if (input.action === "REPLY" ? actor.role !== "TEACHER" : !isAdmin) {
    throw new InquiryError("FORBIDDEN", "This action is not available to you.", 403);
  }
  if (input.action !== "CLOSE" && (input.message?.trim().length ?? 0) < 2) {
    throw new InquiryError("VALIDATION_ERROR", "Write a message.", 400);
  }
  return prisma.$transaction(async (tx) => {
    const inquiry = await tx.earningsInquiry.findFirst({
      where: { id: input.inquiryId, academyId: actor.academyId, ...(isAdmin ? {} : { teacher: { userId: actor.id } }) },
      select: { id: true, status: true, teacher: { select: { userId: true } } },
    });
    if (!inquiry) throw new InquiryError("NOT_FOUND", "Inquiry not found.", 404);
    if (inquiry.status === "CLOSED") throw new InquiryError("CLOSED", "This inquiry is closed.", 409);
    const now = new Date();
    const nextStatus = input.action === "CLOSE" ? "CLOSED" : input.action === "RESPOND" ? "ANSWERED" : "OPEN";
    // Conditional on not CLOSED: a concurrent close wins once.
    const updated = await tx.earningsInquiry.updateMany({
      where: { id: inquiry.id, status: { not: "CLOSED" } },
      data: { status: nextStatus, ...(input.action === "CLOSE" ? { closedAt: now, closedById: actor.id } : {}) },
    });
    if (updated.count !== 1) throw new InquiryError("CLOSED", "This inquiry is closed.", 409);
    await tx.earningsInquiryEvent.create({
      data: {
        academyId: actor.academyId,
        inquiryId: inquiry.id,
        eventType: input.action === "REPLY" ? "TEACHER_REPLY" : input.action === "RESPOND" ? "RESPONDED" : "CLOSED",
        actorUserId: actor.id,
        actorRole: isAdmin ? "ADMIN" : "TEACHER",
        message: input.message?.trim() || null,
      },
    });
    if (input.action !== "REPLY") {
      await tx.notificationJob.createMany({
        data: [{
          academyId: actor.academyId,
          sessionId: null,
          recipientUserId: inquiry.teacher.userId,
          kind: input.action === "CLOSE" ? "EARNINGS_INQUIRY_CLOSED" : "EARNINGS_INQUIRY_ANSWERED",
          dedupKey: `EARNINGS_INQUIRY_${input.action}:${inquiry.id}:${now.getTime()}`,
          scheduledFor: now,
          payload: { inquiryId: inquiry.id },
        }],
        skipDuplicates: true,
      });
    }
    return { id: inquiry.id, status: nextStatus };
  });
}

/** Inquiries with their history: the teacher's own (teacherId) or the academy's (Admin). Closed ones for 60 days. */
export async function listEarningsInquiries(input: { academyId: string; teacherId?: string }) {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  return prisma.earningsInquiry.findMany({
    where: { academyId: input.academyId, ...(input.teacherId ? { teacherId: input.teacherId } : {}), OR: [{ status: { not: "CLOSED" } }, { closedAt: { gte: since } }] },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      status: true,
      teacher: { select: { user: { select: { displayName: true } } } },
      payrollLedger: { select: { entryType: true, amountMinor: true, currency: true, createdAt: true } },
      events: { orderBy: { createdAt: "asc" }, select: { id: true, eventType: true, actorRole: true, message: true, createdAt: true } },
    },
  });
}
