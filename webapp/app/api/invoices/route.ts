import { NextResponse } from "next/server";
import { Prisma } from "../../../generated/prisma/client";

import { requireSensitiveStepUp } from "../../../lib/auth/step-up";
import { requireApiRoles } from "../../../lib/dal";
import { isPhase6bReady } from "../../../lib/billing/readiness";
import { requireStudentFinanceAccess } from "../../../lib/guards/student-finance";
import { writePaymentAudit } from "../../../lib/payments/audit";
import { prisma } from "../../../lib/prisma";
import { invoiceCreateSchema } from "../../../lib/validation/financial";
import { requireSameOrigin } from "../../../lib/request";

import { getPayPerSessionConfig } from "../../../lib/billing/pay-per-session";
/**
 * List invoices with role-based scoping:
 * - ADMIN: all invoices in academy (optional ?studentId)
 * - GUARDIAN: invoices for linked children (optional ?studentId)
 * - STUDENT: adult without guardian only; students with a guardian are rejected with 403
 * - SUPERVISOR: rejected with 403 (no money access)
 */
export async function GET(request: Request) {
  const { user, error } = await requireApiRoles(["ADMIN", "GUARDIAN", "STUDENT"]);
  if (error) return error;

  if (user.role === "STUDENT") {
    try {
      await requireStudentFinanceAccess(user.id);
    } catch {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Students with a guardian cannot access financial operations." } },
        { status: 403 }
      );
    }
  }

  const { searchParams } = new URL(request.url);
  const studentIdParam = searchParams.get("studentId");

  const whereClause: Prisma.InvoiceWhereInput = {
    academyId: user.academyId,
  };

  if (user.role === "STUDENT") {
    const student = await prisma.student.findUnique({
      where: { userId: user.id },
      select: { id: true, guardianId: true, isAdult: true },
    });
    if (!student || student.guardianId || !student.isAdult) {
      return NextResponse.json(
        { error: { code: "FORBIDDEN", message: "Students with a guardian cannot access financial operations." } },
        { status: 403 }
      );
    }
    whereClause.studentId = student.id;
  } else if (user.role === "GUARDIAN") {
    const guardian = await prisma.guardian.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!guardian) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Guardian not found." } }, { status: 404 });
    }
    whereClause.student = { guardianId: guardian.id };
    if (studentIdParam) {
      whereClause.studentId = studentIdParam;
    }
  } else if (user.role === "ADMIN") {
    if (studentIdParam) {
      whereClause.studentId = studentIdParam;
    }
  }

  const invoices = await prisma.invoice.findMany({
    where: whereClause,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      studentId: true,
      amountMinor: true,
      currency: true,
      provider: true,
      packageType: true,
      sessionsPurchased: true,
      status: true,
      createdAt: true,
      paidAt: true,
      student: {
        select: {
          user: { select: { displayName: true } },
        },
      },
    },
  });

  return NextResponse.json({
    data: invoices.map((inv) => ({
      ...inv,
      amountMinor: inv.amountMinor.toString(),
    })),
  });
}

/**
 * Admin creates a PENDING invoice for one student. The amount is whatever the Admin
 * enters (Admin-set pricing; no invented plan prices). The checkout later reads the
 * amount from THIS row — never from the client.
 */
export async function POST(request: Request) {
  const crossOrigin = requireSameOrigin(request);
  if (crossOrigin) return crossOrigin;
  const { user, error } = await requireApiRoles(["ADMIN"]);
  if (error) return error;
  // Batch 5 D2: invoice (package) creation needs a password confirmed in the last 5 minutes.
  const stepUp = await requireSensitiveStepUp(request, user, { financial: true });
  if (stepUp) return stepUp;
  const parsed = invoiceCreateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Invalid invoice details.", fields: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }
  // A4 (owner, 2026-10-26): annual plans cannot be sold until their monthly grant
  // (PLAN_GRANT, design F) exists — a paid annual invoice would grant nothing after
  // month 1. Billing plans stay editable; existing annual rows are untouched.
  if (parsed.data.packageType === "ANNUAL_PLAN") {
    return NextResponse.json({ error: { code: "ANNUAL_PLAN_DISABLED", message: "Annual plans cannot be invoiced yet." } }, { status: 409 });
  }
  // B5 (S7): "على كيفك" session count within the Admin-configured min/max (CONTEXT §7.2).
  if (parsed.data.packageType === "PAY_PER_SESSION") {
    const limits = await getPayPerSessionConfig(user.academyId);
    if (parsed.data.sessionsPurchased < limits.minSessions || parsed.data.sessionsPurchased > limits.maxSessions) {
      return NextResponse.json(
        {
          error: {
            code: "PAY_PER_SESSION_OUT_OF_RANGE",
            message: `Pay-per-session invoices must have between ${limits.minSessions} and ${limits.maxSessions} sessions.`,
            fields: { sessionsPurchased: [`${limits.minSessions}–${limits.maxSessions}`] },
          },
        },
        { status: 400 },
      );
    }
  }
  const student = await prisma.student.findFirst({
    where: { id: parsed.data.studentId, academyId: user.academyId },
    select: { id: true },
  });
  if (!student) return NextResponse.json({ error: { code: "NOT_FOUND", message: "Student not found." } }, { status: 404 });
  // Exchange-rate snapshot: selected from the academy's server-side ExchangeRates
  // configuration (never from client input). The invoice's rate is snapshotted at
  // creation so historical invoices keep the rate that applied when they were
  // created; EGP invoices need no conversion against the academy's base currency.
  // Before the Phase 6b migration is applied (or with no rate configured) the
  // snapshot stays null, exactly like the previous optional-field behavior.
  let exchangeRate: Prisma.Decimal | null = null;
  if (parsed.data.currency !== "EGP" && (await isPhase6bReady())) {
    const rate = await prisma.exchangeRate.findFirst({
      where: { academyId: user.academyId, fromCurrency: parsed.data.currency, toCurrency: "EGP" },
      orderBy: { effectiveFrom: "desc" },
      select: { rate: true },
    });
    exchangeRate = rate?.rate ?? null;
  }
  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        academyId: user.academyId,
        studentId: student.id,
        amountMinor: BigInt(parsed.data.amountMinor),
        currency: parsed.data.currency,
        provider: parsed.data.provider,
        exchangeRate,
        packageType: parsed.data.packageType,
        sessionsPurchased: parsed.data.sessionsPurchased,
        status: "PENDING",
      },
      select: { id: true, amountMinor: true, currency: true, status: true, packageType: true, sessionsPurchased: true, createdAt: true },
    });
    // Payment audit (Session 3, Slice A): CREATED commits with the invoice itself —
    // fail-closed; an audit failure aborts the create (retry-safe, idempotent-free).
    await writePaymentAudit({
      academyId: user.academyId,
      invoiceId: created.id,
      eventType: "CREATED",
      actorId: user.id,
      actorRole: "ADMIN",
      metadata: {
        provider: parsed.data.provider,
        amountMinor: created.amountMinor.toString(),
        currency: created.currency,
        packageType: created.packageType,
        sessionsPurchased: created.sessionsPurchased,
      },
    }, tx);
    return created;
  });
  return NextResponse.json({ data: { ...invoice, amountMinor: invoice.amountMinor.toString() } }, { status: 201 });
}
