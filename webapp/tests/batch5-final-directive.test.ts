/**
 * Batch 5 final directive (owner, 2026-12-09): group payroll policy decisions, server-side step-up on the
 * listed sensitive operations, the per-academy group scheduling switch, localized API errors and the
 * academy message brand. Prisma is mocked: logic only (real-database behavior is verified separately by
 * scripts/verify-batch5-db.ts on a disposable PostgreSQL).
 */
import { NextResponse } from "next/server";

import { decideGroupPay, proportionalAmountMinor } from "../lib/payroll/group-policy";
import { formatNotificationMessage } from "../lib/messaging/templates";
import { requireSensitiveStepUp } from "../lib/auth/step-up";
import { prisma } from "../lib/prisma";

jest.mock("server-only", () => ({}));
jest.mock("../lib/auth/step-up", () => ({ requireSensitiveStepUp: jest.fn() }));
jest.mock("../lib/dal", () => ({
  requireApiRole: jest.fn().mockResolvedValue({ user: { id: "admin-1", academyId: "academy-1", role: "ADMIN" }, error: null }),
  requireApiRoles: jest.fn().mockResolvedValue({ user: { id: "admin-1", academyId: "academy-1", role: "ADMIN" }, error: null }),
}));
jest.mock("../lib/request", () => ({
  ...jest.requireActual("../lib/request"),
  requireSameOrigin: () => null,
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    academySetting: { upsert: jest.fn(), findUnique: jest.fn() },
    session: { count: jest.fn() },
    recurrenceSeries: { count: jest.fn() },
    exchangeRate: { create: jest.fn() },
    invoice: { findFirst: jest.fn() },
  },
}));

const denied = () => NextResponse.json({ error: { code: "STEP_UP_REQUIRED", message: "Confirm your password to continue." } }, { status: 403 });
const json = (body: unknown) => new Request("http://localhost/api/x", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost" }, body: JSON.stringify(body) });

beforeEach(() => jest.clearAllMocks());

describe("group payroll policy (D5)", () => {
  const all = { complete: true, attended: 2, total: 2 };
  const half = { complete: true, attended: 1, total: 2 };
  const none = { complete: true, attended: 0, total: 2 };
  const pending = { complete: false, attended: 1, total: 2 };

  test("nothing is decided before every roster report is approved, and nobody attending never pays", () => {
    for (const policy of ["ALL_ATTENDED", "FULL_IF_ANY_ATTENDED", "PROPORTIONAL", "MANUAL_REVIEW"] as const) {
      expect(decideGroupPay(policy, pending)).toEqual({ kind: "NONE" });
      expect(decideGroupPay(policy, none)).toEqual({ kind: "NONE" });
    }
  });

  test("ALL_ATTENDED (default, the previous A6 rule): full only when everyone attended, otherwise the Admin decides", () => {
    expect(decideGroupPay("ALL_ATTENDED", all)).toEqual({ kind: "FULL" });
    expect(decideGroupPay("ALL_ATTENDED", half)).toEqual({ kind: "MANUAL" });
  });

  test("FULL_IF_ANY_ATTENDED, PROPORTIONAL and MANUAL_REVIEW", () => {
    expect(decideGroupPay("FULL_IF_ANY_ATTENDED", half)).toEqual({ kind: "FULL" });
    expect(decideGroupPay("PROPORTIONAL", half)).toEqual({ kind: "PROPORTIONAL", attended: 1, total: 2 });
    expect(decideGroupPay("PROPORTIONAL", all)).toEqual({ kind: "FULL" });
    expect(decideGroupPay("MANUAL_REVIEW", all)).toEqual({ kind: "MANUAL" });
  });

  test("proportional amounts are half-up integer minor units", () => {
    expect(proportionalAmountMinor(10_000, 1, 2)).toBe(5_000);
    expect(proportionalAmountMinor(10_000, 1, 3)).toBe(3_333);
    expect(proportionalAmountMinor(10_000, 2, 3)).toBe(6_667);
    expect(proportionalAmountMinor(1, 1, 3)).toBe(0);
  });
});

describe("server-side step-up (D2)", () => {
  test("a refused step-up stops a financial route before anything is written", async () => {
    jest.mocked(requireSensitiveStepUp).mockResolvedValue(denied());
    const { POST } = await import("../app/api/admin/billing/exchange-rates/route");
    const response = await POST(json({ currency: "USD", rateMinor: 5000 }));
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("STEP_UP_REQUIRED");
    expect(prisma.exchangeRate.create).not.toHaveBeenCalled();
  });

  test("the group payroll policy is a password-confirmed financial setting", async () => {
    jest.mocked(requireSensitiveStepUp).mockResolvedValue(denied());
    const { PUT } = await import("../app/api/admin/settings/group-payroll-policy/route");
    expect((await PUT(json({ policy: "PROPORTIONAL" }))).status).toBe(403);
    expect(prisma.academySetting.upsert).not.toHaveBeenCalled();
    expect(requireSensitiveStepUp).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "admin-1" }), { financial: true });

    jest.mocked(requireSensitiveStepUp).mockResolvedValue(null);
    expect((await PUT(json({ policy: "PROPORTIONAL" }))).status).toBe(200);
    expect(prisma.academySetting.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { academyId_key: { academyId: "academy-1", key: "group_payroll_policy" } },
      create: expect.objectContaining({ value: "PROPORTIONAL" }),
    }));
  });

  test("an unsupported policy is refused before step-up", async () => {
    const { PUT } = await import("../app/api/admin/settings/group-payroll-policy/route");
    expect((await PUT(json({ policy: "HALF_ALWAYS" }))).status).toBe(400);
    expect(requireSensitiveStepUp).not.toHaveBeenCalled();
  });
});

describe("group scheduling switch (D5)", () => {
  test("turning it off with upcoming group bookings needs the Admin's explicit choice; nothing is cancelled", async () => {
    jest.mocked(prisma.session.count).mockResolvedValue(3);
    jest.mocked(prisma.recurrenceSeries.count).mockResolvedValue(1);
    const { PUT } = await import("../app/api/admin/settings/group-scheduling/route");
    const refused = await PUT(json({ enabled: false }));
    expect(refused.status).toBe(409);
    expect((await refused.json()).error).toMatchObject({ code: "GROUP_BOOKINGS_DECISION_REQUIRED", upcomingSessions: 3, activeSeries: 1 });
    expect(prisma.academySetting.upsert).not.toHaveBeenCalled();

    const kept = await PUT(json({ enabled: false, existingBookings: "KEEP" }));
    expect(kept.status).toBe(200);
    expect(prisma.academySetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ academyId: "academy-1", value: false }) }));
  });

  test("the backend guard blocks only GROUP while the academy's switch is off", async () => {
    const { groupSchedulingBlocked } = await import("../lib/sessions/group-scheduling");
    jest.mocked(prisma.academySetting.findUnique).mockResolvedValue(null);
    await expect(groupSchedulingBlocked("academy-1", "GROUP")).resolves.toBe(true);
    await expect(groupSchedulingBlocked("academy-1", "PRIVATE")).resolves.toBe(false);
    jest.mocked(prisma.academySetting.findUnique).mockResolvedValue({ value: true } as never);
    await expect(groupSchedulingBlocked("academy-1", "GROUP")).resolves.toBe(false);
    expect(prisma.academySetting.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { academyId_key: { academyId: "academy-1", key: "show_group_scheduling" } } }));
  });
});

describe("academy message brand (B5-31)", () => {
  test("the header defaults to the current brand and carries another academy's own name", () => {
    expect(formatNotificationMessage("Hello", "en", null).startsWith("*ZarabicSchool*\n\nHello")).toBe(true);
    expect(formatNotificationMessage("Hello", "en", null, null, "Noor Academy").startsWith("*Noor Academy*\n\nHello")).toBe(true);
  });
});
