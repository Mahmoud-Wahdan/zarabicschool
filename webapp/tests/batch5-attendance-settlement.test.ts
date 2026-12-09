/**
 * Batch 5 money and entitlement paths (DECISIONS A1, A6, A9, E1–E3, Q3), with Prisma fully mocked — these pin
 * the application logic only; database constraints and triggers are NOT exercised here:
 * - group teacher pay: automatic only when every roster report is approved and everyone attended;
 * - absence keeps the lesson reserved (E2); corrections restore-and-hold or consume the held lesson once;
 * - makeup booking: the held lesson moves on the same package, expired package needs approval (E3), one
 *   outstanding attempt per chain, no branches, no approval path that creates credit;
 * - automatic MISSED: durable activation time, re-checked under the lock, Free Trials to no-show review (E1).
 */
jest.mock("server-only", () => ({}));
jest.mock("../lib/payroll/rates", () => ({
  ...jest.requireActual("../lib/payroll/rates"),
  getRateForSession: jest.fn().mockResolvedValue({
    teacherRateId: "rate-1",
    academyDefaultTeacherRateId: null,
    source: "CUSTOM",
    hourlyRateMinor: 10_000,
    currency: "EGP",
  }),
}));
jest.mock("../lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    session: { findMany: jest.fn() },
    academy: { findMany: jest.fn() },
    academySetting: { upsert: jest.fn(), findUniqueOrThrow: jest.fn() },
  },
}));
jest.mock("../lib/reports/session-completion", () => ({ lockSessionForReport: jest.fn() }));
jest.mock("../lib/scheduling/checks", () => ({
  ...jest.requireActual("../lib/scheduling/checks"),
  resolveParticipants: jest.fn().mockResolvedValue({ overrodeAssignment: false }),
  assertTeacherFree: jest.fn(),
}));
jest.mock("../lib/credits/reservation", () => ({ reserveCredit: jest.fn() }));
jest.mock("../lib/scheduling/makeup", () => ({
  ...jest.requireActual("../lib/scheduling/makeup"),
  makeupChainRoot: jest.fn().mockResolvedValue({ id: "root" }),
  makeupChainSessions: jest.fn(),
  makeupWindowFor: jest.fn().mockResolvedValue({
    rootSessionId: "root",
    originalStart: new Date("2026-12-10T08:00:00Z"),
    deadline: new Date("2027-01-10T22:00:00Z"),
    lastDay: "2027-01-10",
    timeZone: "Africa/Cairo",
  }),
}));

import { correctStudentAttendance } from "../lib/attendance/correction";
import { reserveCredit } from "../lib/credits/reservation";
import { prisma } from "../lib/prisma";
import { settleGroupTeacherSide } from "../lib/reports/settlement-seam";
import { makeupChainSessions } from "../lib/scheduling/makeup";
import { createReplacementSession } from "../lib/scheduling/replacement";
import { processAutoMissedSessions } from "../lib/worker/auto-missed";

function runWith(tx: unknown) {
  jest.mocked(prisma.$transaction).mockImplementation(((callback: (client: unknown) => unknown) => callback(tx)) as never);
}

beforeEach(() => jest.clearAllMocks());

type Roster = { studentId: string; attendanceStatus: string }[];

function groupTx(roster: Roster, approvedStudentIds: string[], existingCredits = 0) {
  return {
    $executeRaw: jest.fn().mockResolvedValue(1),
    sessionStudent: { findMany: jest.fn().mockResolvedValue(roster) },
    report: { findMany: jest.fn().mockResolvedValue(approvedStudentIds.map((studentId) => ({ studentId }))) },
    session: { findUniqueOrThrow: jest.fn().mockResolvedValue({ scheduledStart: new Date("2026-12-10T10:00:00Z"), durationMinutes: 60, teacherId: "t1" }) },
    payrollLedger: { createMany: jest.fn().mockResolvedValue({ count: 1 }), count: jest.fn().mockResolvedValue(existingCredits) },
    user: { findMany: jest.fn().mockResolvedValue([{ id: "admin-1" }]) },
    notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    // Batch 5 D5: no academy policy row → the default ALL_ATTENDED (the A6 rule these tests pin).
    academySetting: { findUnique: jest.fn().mockResolvedValue(null) },
  };
}

const groupInput = { academyId: "a1", sessionId: "s1", reportId: "r2" };

describe("group teacher pay (A6)", () => {
  test("waits while a roster report is still unapproved", async () => {
    const tx = groupTx([{ studentId: "x", attendanceStatus: "ATTENDED" }, { studentId: "y", attendanceStatus: "PENDING" }], ["x"]);
    await settleGroupTeacherSide(tx as never, groupInput);
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.payrollLedger.createMany).not.toHaveBeenCalled();
  });

  test("everyone attended: one automatic credit for the scheduled minutes", async () => {
    const tx = groupTx([{ studentId: "x", attendanceStatus: "ATTENDED" }, { studentId: "y", attendanceStatus: "ATTENDED" }], ["x", "y"]);
    await settleGroupTeacherSide(tx as never, groupInput);
    expect(tx.payrollLedger.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ sessionId: "s1", reportId: "r2", entryType: "SESSION_CREDIT", amountMinor: 10_000, minutesCredited: 60 })],
      skipDuplicates: true,
    });
  });

  test("partial attendance: no automatic credit, one Admin item", async () => {
    const tx = groupTx([{ studentId: "x", attendanceStatus: "ATTENDED" }, { studentId: "y", attendanceStatus: "STUDENT_ABSENT" }], ["x", "y"]);
    await settleGroupTeacherSide(tx as never, groupInput);
    expect(tx.payrollLedger.createMany).not.toHaveBeenCalled();
    expect(tx.notificationJob.createMany.mock.calls[0][0].data[0]).toMatchObject({ kind: "GROUP_PARTIAL_ATTENDANCE" });
  });

  test("nobody attended: no pay and no item", async () => {
    const tx = groupTx([{ studentId: "x", attendanceStatus: "STUDENT_ABSENT" }], ["x"]);
    await settleGroupTeacherSide(tx as never, groupInput);
    expect(tx.payrollLedger.createMany).not.toHaveBeenCalled();
    expect(tx.notificationJob.createMany).not.toHaveBeenCalled();
  });
});

const actor = { id: "staff-1", role: "SUPERVISOR", academyId: "a1" };
const ended = new Date("2026-12-10T11:00:00Z");
const now = new Date("2026-12-12T10:00:00Z");

function correctionTx(options: {
  attendance: string;
  ledger: { id: string; entryType: string; sessionsDelta: number; subscriptionId: string }[];
  credit: boolean;
  reservation?: { id: string; status: string; subscriptionId: string } | null;
  makeups?: number;
}) {
  return {
    session: {
      findFirst: jest.fn().mockResolvedValue({
        id: "s1",
        status: "COMPLETED",
        scheduledStart: new Date("2026-12-10T10:00:00Z"),
        scheduledEnd: ended,
        students: [{ attendanceStatus: options.attendance, trialSession: null }],
      }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        sessionType: "PRIVATE",
        teacherAttendance: null,
        scheduledStart: new Date("2026-12-10T10:00:00Z"),
        durationMinutes: 60,
        teacherId: "t1",
        students: [{ attendanceStatus: options.attendance === "ATTENDED" ? "STUDENT_ABSENT" : "ATTENDED" }],
      }),
      count: jest.fn().mockResolvedValue(options.makeups ?? 0),
    },
    report: { findFirst: jest.fn().mockResolvedValue({ id: "r1" }) },
    attendanceResolution: { findUnique: jest.fn().mockResolvedValue(null) },
    subscriptionLedger: {
      findMany: jest.fn().mockResolvedValue(options.ledger),
      create: jest.fn().mockResolvedValue({ id: "ledger-new" }),
      aggregate: jest.fn().mockResolvedValue({ _sum: { sessionsDelta: 3 } }),
    },
    sessionReservation: {
      findUnique: jest.fn().mockResolvedValue(options.reservation ?? null),
      update: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: "res-new" }),
    },
    subscription: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn().mockResolvedValue(null) },
    sessionStudent: { update: jest.fn() },
    payrollLedger: {
      findFirst: jest.fn().mockResolvedValue(options.credit ? { id: "credit-1" } : null),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    user: { findMany: jest.fn().mockResolvedValue([{ id: "admin-1" }]) },
    notificationJob: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    sessionEvent: { create: jest.fn() },
  };
}

describe("attendance correction (A9, E2)", () => {
  test("present → absent: the lesson comes back (+1), is held for the makeup, and paid credit goes to reconciliation", async () => {
    const tx = correctionTx({
      attendance: "ATTENDED",
      ledger: [{ id: "d1", entryType: "SESSION_DEDUCTION", sessionsDelta: -1, subscriptionId: "sub1" }],
      credit: true,
      reservation: { id: "res-1", status: "CONSUMED", subscriptionId: "sub1" },
    });
    runWith(tx);
    const effect = await correctStudentAttendance(actor, { sessionId: "s1", studentId: "st1", outcome: "STUDENT_ABSENT", reason: "Teacher confirmed the student left before start" }, now);
    expect(tx.subscriptionLedger.create).toHaveBeenCalledWith({
      data: { academyId: "a1", subscriptionId: "sub1", sessionId: "s1", entryType: "ADMIN_ADJUSTMENT", sessionsDelta: 1 },
      select: { id: true },
    });
    expect(tx.sessionReservation.update).toHaveBeenCalledWith({ where: { id: "res-1" }, data: { status: "RESERVED", releasedAt: null, subscriptionId: "sub1" } });
    expect(tx.payrollLedger.createMany).not.toHaveBeenCalled();
    expect(effect).toEqual({ lessonsDelta: 1, teacherPayPosted: false, reconciliationRequired: true, groupCompensationRequired: false });
  });

  test("absent → present: the held lesson is consumed and deducted once from its own package", async () => {
    const tx = correctionTx({ attendance: "STUDENT_ABSENT", ledger: [], credit: false, reservation: { id: "res-1", status: "RESERVED", subscriptionId: "sub-held" } });
    runWith(tx);
    const effect = await correctStudentAttendance(actor, { sessionId: "s1", studentId: "st1", outcome: "ATTENDED", reason: "Zoom log shows the student attended" }, now);
    expect(tx.sessionReservation.update).toHaveBeenCalledWith({ where: { id: "res-1" }, data: { status: "CONSUMED" } });
    expect(tx.subscriptionLedger.create.mock.calls[0][0].data).toEqual({
      academyId: "a1", subscriptionId: "sub-held", sessionId: "s1", reportId: "r1", entryType: "SESSION_DEDUCTION", sessionsDelta: -1,
    });
    expect(tx.payrollLedger.createMany).toHaveBeenCalledTimes(1);
    expect(effect).toMatchObject({ lessonsDelta: -1, teacherPayPosted: true });
  });

  test("a deduction already restored once is taken again as an adjustment, never a second SESSION_DEDUCTION", async () => {
    const tx = correctionTx({
      attendance: "STUDENT_ABSENT",
      ledger: [
        { id: "d1", entryType: "SESSION_DEDUCTION", sessionsDelta: -1, subscriptionId: "sub1" },
        { id: "a1", entryType: "ADMIN_ADJUSTMENT", sessionsDelta: 1, subscriptionId: "sub1" },
      ],
      credit: true,
      reservation: { id: "res-1", status: "RESERVED", subscriptionId: "sub1" },
    });
    runWith(tx);
    await correctStudentAttendance(actor, { sessionId: "s1", studentId: "st1", outcome: "ATTENDED", reason: "Corrected back after review" }, now);
    expect(tx.subscriptionLedger.create.mock.calls[0][0].data).toMatchObject({ entryType: "ADMIN_ADJUSTMENT", sessionsDelta: -1 });
  });

  test("refused while a makeup exists for the absence", async () => {
    const tx = correctionTx({ attendance: "STUDENT_ABSENT", ledger: [], credit: false, makeups: 1 });
    runWith(tx);
    await expect(
      correctStudentAttendance(actor, { sessionId: "s1", studentId: "st1", outcome: "ATTENDED", reason: "Should be refused" }, now),
    ).rejects.toMatchObject({ code: "MAKEUP_EXISTS" });
    expect(tx.subscriptionLedger.create).not.toHaveBeenCalled();
  });
});

const makeupInput = {
  academyId: "a1",
  actorId: "staff-1",
  actorRole: "SUPERVISOR",
  sourceSessionId: "src",
  teacherId: "t1",
  subjectId: "sub",
  sessionType: "PRIVATE" as const,
  scheduledStart: new Date("2026-12-20T08:00:00Z"),
  scheduledEnd: new Date("2026-12-20T09:00:00Z"),
  timezone: "Africa/Cairo",
  zoomJoinUrl: "https://zoom.us/j/1",
  studentIds: ["st1"],
};

function makeupTx(options: { held: boolean; subscription?: { packageType: string; status: string; periodEndsAt: Date | null } }) {
  return {
    $queryRaw: jest.fn().mockResolvedValue([]),
    sessionStudent: { findMany: jest.fn().mockResolvedValue([{ studentId: "st1" }]) },
    session: { create: jest.fn().mockResolvedValue({ id: "makeup-1", replacementForSessionId: "src" }) },
    sessionReservation: {
      findUnique: jest.fn().mockImplementation(({ where }: { where: { sessionId_studentId: { sessionId: string } } }) =>
        where.sessionId_studentId.sessionId === "src" && options.held ? { id: "res-src", status: "RESERVED", subscriptionId: "sub-held" } : null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn().mockResolvedValue({ id: "res-makeup" }),
      update: jest.fn(),
    },
    subscription: {
      findUniqueOrThrow: jest.fn().mockResolvedValue(options.subscription ?? { packageType: "PAY_PER_SESSION", status: "ACTIVE", periodEndsAt: null }),
    },
    sessionEvent: { create: jest.fn() },
  };
}

const chain = (nodes: { id: string; status: string; replacementForSessionId: string | null; studentIds: string[] }[]) =>
  jest.mocked(makeupChainSessions).mockResolvedValue(nodes);

describe("makeup booking (E2, E3, chain integrity)", () => {
  test("moves the held lesson to the makeup on the same package without a new reservation search", async () => {
    chain([{ id: "src", status: "MISSED", replacementForSessionId: null, studentIds: ["st1"] }]);
    const tx = makeupTx({ held: true });
    await createReplacementSession(tx as never, makeupInput);
    expect(tx.sessionReservation.updateMany).toHaveBeenCalledWith({ where: { id: "res-src", status: "RESERVED" }, data: expect.objectContaining({ status: "RELEASED" }) });
    expect(tx.sessionReservation.create).toHaveBeenCalledWith({
      data: { academyId: "a1", sessionId: "makeup-1", studentId: "st1", subscriptionId: "sub-held" },
      select: { id: true },
    });
    expect(reserveCredit).not.toHaveBeenCalled();
    expect(tx.sessionEvent.create.mock.calls[0][0].data).toMatchObject({ eventType: "MAKEUP_LINKED", after: expect.objectContaining({ reservationStatus: "TRANSFERRED" }) });
  });

  test("an expired package needs an approval reason; with one, the held lesson is used and the reason recorded", async () => {
    chain([{ id: "src", status: "MISSED", replacementForSessionId: null, studentIds: ["st1"] }]);
    const expired = { packageType: "MONTHLY_PLAN", status: "ACTIVE", periodEndsAt: new Date("2026-12-15T00:00:00Z") };
    await expect(createReplacementSession(makeupTx({ held: true, subscription: expired }) as never, makeupInput)).rejects.toMatchObject({
      code: "PACKAGE_EXPIRED_APPROVAL_REQUIRED",
    });
    const tx = makeupTx({ held: true, subscription: expired });
    await createReplacementSession(tx as never, { ...makeupInput, packageApprovalReason: "Family travelled; owner agreed" });
    expect(tx.sessionEvent.create.mock.calls[0][0].data.reason).toContain("Expired package approval: Family travelled; owner agreed");
  });

  test("an active package with no free lesson is refused even with an approval reason (no credit is created)", async () => {
    chain([{ id: "src", status: "CANCELLED", replacementForSessionId: null, studentIds: ["st1"] }]);
    jest.mocked(reserveCredit).mockResolvedValue(false);
    await expect(
      createReplacementSession(makeupTx({ held: false }) as never, { ...makeupInput, packageApprovalReason: "Please allow" }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_SESSION_CREDIT" });
  });

  test("one outstanding attempt per chain: a scheduled attempt anywhere in the chain blocks a new one", async () => {
    chain([
      { id: "root", status: "COMPLETED", replacementForSessionId: null, studentIds: ["st1"] },
      { id: "m1", status: "MISSED", replacementForSessionId: "root", studentIds: ["st1"] },
      { id: "m2", status: "SCHEDULED", replacementForSessionId: "m1", studentIds: ["st1"] },
    ]);
    await expect(createReplacementSession(makeupTx({ held: true }) as never, { ...makeupInput, sourceSessionId: "root" })).rejects.toMatchObject({
      code: "MAKEUP_ALREADY_SCHEDULED",
    });
  });

  test("no branches: a session that already has an attempt cannot get another; book from the latest", async () => {
    chain([
      { id: "src", status: "COMPLETED", replacementForSessionId: null, studentIds: ["st1"] },
      { id: "m1", status: "MISSED", replacementForSessionId: "src", studentIds: ["st1"] },
    ]);
    await expect(createReplacementSession(makeupTx({ held: true }) as never, makeupInput)).rejects.toMatchObject({ code: "MAKEUP_NOT_LATEST_ATTEMPT" });
  });

  test("a different original session of the same student is independent", async () => {
    chain([{ id: "src", status: "MISSED", replacementForSessionId: null, studentIds: ["st1"] }]);
    await expect(createReplacementSession(makeupTx({ held: true }) as never, makeupInput)).resolves.toMatchObject({ id: "makeup-1" });
  });
});

describe("automatic MISSED (Q3, E1, durable activation)", () => {
  const activation = new Date("2026-12-01T00:00:00Z");

  function autoTx(counts: { joinClicks: number; reports: number }, trials: { id: string; entitlementId: string }[] = []) {
    return {
      session: {
        findUnique: jest.fn().mockResolvedValue({ academyId: "a1", status: "SCHEDULED", teacherAttendance: null, scheduledEnd: ended, _count: counts }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      sessionEvent: { create: jest.fn() },
      trialSession: { findMany: jest.fn().mockResolvedValue(trials), update: jest.fn() },
      trialEntitlement: { updateMany: jest.fn() },
      trialEvent: { create: jest.fn() },
    };
  }

  function setupAcademy(candidates: { id: string }[]) {
    jest.mocked(prisma.academy.findMany).mockResolvedValue([{ id: "a1" }] as never);
    jest.mocked(prisma.academySetting.findUniqueOrThrow).mockResolvedValue({ value: activation.toISOString() } as never);
    jest.mocked(prisma.session.findMany).mockResolvedValue(candidates as never);
  }

  test("processes everything ended since activation (catch-up after downtime) and keeps reservations", async () => {
    setupAcademy([{ id: "s1" }]);
    const tx = autoTx({ joinClicks: 0, reports: 0 });
    runWith(tx);
    expect(await processAutoMissedSessions(now)).toBe(1);
    const where = jest.mocked(prisma.session.findMany).mock.calls[0][0]!.where as { scheduledEnd: { gte: Date; lte: Date } };
    expect(where.scheduledEnd).toEqual({ lte: now, gte: activation });
    expect(prisma.academySetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: {} }));
    expect(tx.session.updateMany).toHaveBeenCalledWith({ where: { id: "s1", status: "SCHEDULED" }, data: { status: "MISSED", missedSource: "AUTO" } });
    expect(tx.sessionEvent.create.mock.calls[0][0].data).toMatchObject({ eventType: "AUTO_MISSED", origin: "SYSTEM", actorUserId: null });
  });

  test("a Free Trial goes to the existing no-show review (E1), with a system trial event", async () => {
    setupAcademy([{ id: "s1" }]);
    const tx = autoTx({ joinClicks: 0, reports: 0 }, [{ id: "trial-1", entitlementId: "ent-1" }]);
    runWith(tx);
    await processAutoMissedSessions(now);
    expect(tx.trialSession.update).toHaveBeenCalledWith({ where: { id: "trial-1" }, data: { status: "REVIEW_REQUIRED" } });
    expect(tx.trialEntitlement.updateMany).toHaveBeenCalledWith({ where: { id: "ent-1", status: "SCHEDULED" }, data: { status: "REVIEW_REQUIRED" } });
    expect(tx.trialEvent.create).toHaveBeenCalledWith({ data: { entitlementId: "ent-1", actorUserId: null, eventType: "SESSION_AUTO_MISSED", trialSessionId: "trial-1" } });
  });

  test("a click or report arriving before the lock leaves the session alone", async () => {
    setupAcademy([{ id: "s1" }]);
    const tx = autoTx({ joinClicks: 1, reports: 0 });
    runWith(tx);
    expect(await processAutoMissedSessions(now)).toBe(0);
    expect(tx.session.updateMany).not.toHaveBeenCalled();
  });
});
