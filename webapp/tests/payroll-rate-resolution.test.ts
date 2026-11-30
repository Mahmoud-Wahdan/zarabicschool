import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Prisma } from "../generated/prisma/client";
import * as payrollRates from "../lib/payroll/rates";
import { estimatePendingEarnings, getRateForSession, getRatesForSessions } from "../lib/payroll/rates";

const migrationPath = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261130171500_default_teacher_hourly_rate",
  "migration.sql",
);

test("adds effective-dated default and teacher policy history without rewriting payroll", () => {
  expect(existsSync(migrationPath)).toBe(true);

  const migration = readFileSync(migrationPath, "utf8");
  const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
  const financialMigration = readFileSync(
    join(
      process.cwd(),
      "prisma",
      "migrations",
      "20261018000000_phase6_financials",
      "migration.sql",
    ),
    "utf8",
  );

  expect(migration).toMatch(/CREATE TABLE "academy_teacher_rates"/);
  expect(migration).toMatch(/CREATE TABLE "teacher_rate_policy_events"/);
  expect(migration).toMatch(/INSERT INTO "teacher_rate_policy_events"/);
  expect(migration).toMatch(/'CUSTOM'/);
  expect(migration).toMatch(/rate_source/);
  expect(migration).toMatch(/academy_default_teacher_rate_id/);
  expect(financialMigration).toMatch(/payroll_ledger_one_session_credit_key/);
  expect(migration).not.toMatch(/DROP INDEX.*payroll_ledger_one_session_credit_key/i);
  expect(migration).not.toMatch(/UPDATE "payroll_ledger" SET "amount_minor"/);
  expect(migration).not.toMatch(/DELETE FROM "(teacher_rates|payroll_ledger)"/);
  expect(schema).toMatch(/model AcademyTeacherRate/);
  expect(schema).toMatch(/model TeacherRatePolicyEvent/);
  expect(schema).toMatch(/enum TeacherRateSource/);
  expect(schema).toMatch(/academyDefaultTeacherRateId/);
});

const customRate = {
  id: "custom-rate-new",
  hourlyRateMinor: 12500,
  currency: "EGP",
};
const defaultRate = {
  id: "academy-rate",
  hourlyRateMinor: 10000,
  currency: "EGP",
};
const sessionStart = new Date("2026-11-30T12:00:00.000Z");

function rateTransaction(
  policyEvent: { policyType: "CUSTOM" | "ACADEMY_DEFAULT"; teacherRate: typeof customRate | null } | null,
  academyRate: typeof defaultRate | null,
) {
  const policies = policyEvent ? [{ ...policyEvent, effectiveFrom: sessionStart }] : [];
  const defaults = academyRate ? [{ ...academyRate, effectiveFrom: sessionStart }] : [];
  return {
    teacherRate: { findFirst: jest.fn().mockResolvedValue(null) },
    teacherRatePolicyEvent: { findMany: jest.fn().mockResolvedValue(policies) },
    academyTeacherRate: { findMany: jest.fn().mockResolvedValue(defaults) },
  } as unknown as Prisma.TransactionClient;
}

test("uses the applicable custom rate ahead of the academy default", async () => {
  const tx = rateTransaction({ policyType: "CUSTOM", teacherRate: customRate }, defaultRate);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).resolves.toEqual({
    id: customRate.id,
    hourlyRateMinor: 12500,
    currency: "EGP",
    source: "TEACHER_CUSTOM",
    teacherRateId: customRate.id,
    academyDefaultTeacherRateId: null,
  });
  expect(tx.academyTeacherRate.findMany).not.toHaveBeenCalled();
});

test("falls back to the applicable academy default when no policy event exists", async () => {
  const tx = rateTransaction(null, defaultRate);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).resolves.toEqual({
    id: defaultRate.id,
    hourlyRateMinor: 10000,
    currency: "EGP",
    source: "ACADEMY_DEFAULT",
    teacherRateId: null,
    academyDefaultTeacherRateId: defaultRate.id,
  });
});

test("a return-to-default policy suppresses an older custom rate", async () => {
  const tx = rateTransaction({ policyType: "ACADEMY_DEFAULT", teacherRate: null }, defaultRate);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).resolves.toMatchObject({
    id: defaultRate.id,
    source: "ACADEMY_DEFAULT",
    teacherRateId: null,
    academyDefaultTeacherRateId: defaultRate.id,
  });
});

test("a later custom policy selects its new rate", async () => {
  const laterCustom = { ...customRate, id: "custom-rate-later", hourlyRateMinor: 13000 };
  const tx = rateTransaction({ policyType: "CUSTOM", teacherRate: laterCustom }, defaultRate);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).resolves.toMatchObject({
    id: laterCustom.id,
    hourlyRateMinor: 13000,
    source: "TEACHER_CUSTOM",
  });
});

test("includes rate policy effective exactly at the session start", async () => {
  const tx = rateTransaction(null, defaultRate);

  await getRateForSession(tx, "academy-1", "teacher-1", sessionStart);

  expect(tx.teacherRatePolicyEvent.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        academyId: "academy-1",
        teacherId: "teacher-1",
        effectiveFrom: { lte: sessionStart },
      }),
    }),
  );
  expect(tx.academyTeacherRate.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ academyId: "academy-1", effectiveFrom: { lte: sessionStart } }),
    }),
  );
});

test("fails explicitly when neither an applicable custom nor default rate exists", async () => {
  const tx = rateTransaction(null, null);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).rejects.toMatchObject({
    code: "NO_TEACHER_RATE",
    status: 409,
  });
});

test("does not fall back when a custom policy has no referenced rate", async () => {
  const tx = rateTransaction({ policyType: "CUSTOM", teacherRate: null }, defaultRate);

  await expect(getRateForSession(tx, "academy-1", "teacher-1", sessionStart)).rejects.toMatchObject({
    code: "INVALID_TEACHER_RATE_POLICY",
  });
  expect(tx.academyTeacherRate.findMany).not.toHaveBeenCalled();
});

test("resolves current manual-payroll currency through the shared policy resolver", async () => {
  const tx = rateTransaction(null, defaultRate);
  const getCurrentRateForTeacher = Reflect.get(payrollRates, "getCurrentRateForTeacher");

  expect(getCurrentRateForTeacher).toEqual(expect.any(Function));
  if (typeof getCurrentRateForTeacher !== "function") return;

  await expect(getCurrentRateForTeacher(tx, "academy-1", "teacher-1", sessionStart)).resolves.toMatchObject({
    source: "ACADEMY_DEFAULT",
    currency: "EGP",
  });
  expect(tx.teacherRatePolicyEvent.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ academyId: "academy-1", teacherId: "teacher-1" }),
    }),
  );
});

test("creates a custom rate and its policy event in the caller transaction", async () => {
  const rate = { id: "created-rate", hourlyRateMinor: 12500, currency: "EGP", effectiveFrom: sessionStart };
  const tx = {
    teacherRate: { create: jest.fn().mockResolvedValue(rate) },
    teacherRatePolicyEvent: { create: jest.fn().mockResolvedValue({ id: "policy-event" }) },
  } as unknown as Prisma.TransactionClient;
  const createCustomTeacherRate = Reflect.get(payrollRates, "createCustomTeacherRate");

  expect(createCustomTeacherRate).toEqual(expect.any(Function));
  if (typeof createCustomTeacherRate !== "function") return;

  await expect(createCustomTeacherRate(tx, {
    academyId: "academy-1",
    teacherId: "teacher-1",
    hourlyRateMinor: 12500,
    currency: "EGP",
    effectiveFrom: sessionStart,
    createdById: "admin-1",
  })).resolves.toEqual(rate);
  expect(tx.teacherRate.create).toHaveBeenCalledTimes(1);
  expect(tx.teacherRatePolicyEvent.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        academyId: "academy-1",
        teacherId: "teacher-1",
        effectiveFrom: sessionStart,
        policyType: "CUSTOM",
        teacherRateId: "created-rate",
        createdById: "admin-1",
      }),
    }),
  );
});

test("resolves each pending session at its scheduled start and retains the applicable source currency", async () => {
  const earlyStart = new Date("2026-11-30T12:00:00.000Z");
  const laterStart = new Date("2026-11-30T14:00:00.000Z");
  const earlyDefault = { ...defaultRate, effectiveFrom: new Date("2026-11-30T00:00:00.000Z") };
  const laterCustom = {
    effectiveFrom: new Date("2026-11-30T13:00:00.000Z"),
    policyType: "CUSTOM" as const,
    teacherRate: { ...customRate, currency: "USD" },
  };
  const tx = {
    teacherRatePolicyEvent: { findMany: jest.fn().mockResolvedValue([laterCustom]) },
    academyTeacherRate: { findMany: jest.fn().mockResolvedValue([earlyDefault]) },
  } as unknown as Prisma.TransactionClient;

  const rates = await getRatesForSessions(tx, "academy-1", "teacher-1", [earlyStart, laterStart]);
  expect(rates).toEqual([
    expect.objectContaining({ source: "ACADEMY_DEFAULT", currency: "EGP" }),
    expect.objectContaining({ source: "TEACHER_CUSTOM", currency: "USD" }),
  ]);
  expect(estimatePendingEarnings([{ durationMinutes: 60 }, { durationMinutes: 120 }], rates)).toEqual({
    byCurrency: new Map([["EGP", 10000], ["USD", 25000]]),
    unavailableCount: 0,
  });
});

test("returns a missing rate per session without fabricating a pending estimate", async () => {
  const tx = {
    teacherRatePolicyEvent: { findMany: jest.fn().mockResolvedValue([]) },
    academyTeacherRate: { findMany: jest.fn().mockResolvedValue([]) },
  } as unknown as Prisma.TransactionClient;

  await expect(getRatesForSessions(tx, "academy-1", "teacher-1", [sessionStart])).resolves.toEqual([null]);
});

test("pending earnings include each uncredited session at most once", () => {
  const getUncreditedPendingSessions = Reflect.get(payrollRates, "getUncreditedPendingSessions");

  expect(getUncreditedPendingSessions).toEqual(expect.any(Function));
  if (typeof getUncreditedPendingSessions !== "function") return;

  const reports = [
    { sessionId: "group-session", durationMinutes: 60, scheduledStart: sessionStart },
    { sessionId: "group-session", durationMinutes: 60, scheduledStart: sessionStart },
    { sessionId: "already-credited", durationMinutes: 45, scheduledStart: sessionStart },
  ];

  expect(getUncreditedPendingSessions(reports, new Set(["already-credited"]))).toEqual([
    { sessionId: "group-session", durationMinutes: 60, scheduledStart: sessionStart },
  ]);
});
