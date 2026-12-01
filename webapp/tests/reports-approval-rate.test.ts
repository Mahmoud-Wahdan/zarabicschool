import type { Prisma } from "../generated/prisma/client";
import { settleApprovedReport } from "../lib/reports/settlement-seam";

const start = new Date("2026-11-30T12:00:00.000Z");
const report = {
  id: "report-1",
  academyId: "academy-1",
  sessionId: "session-1",
  studentId: "student-1",
  teacherId: "teacher-1",
  attendanceOutcome: "ATTENDED" as const,
};

function settlementTransaction(academyRate: { id: string; hourlyRateMinor: number; currency: string } | null) {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    session: {
      findUnique: jest.fn().mockResolvedValue({
        id: report.sessionId,
        scheduledStart: start,
        durationMinutes: 60,
        teacherId: report.teacherId,
        status: "COMPLETED",
      }),
    },
    attendanceResolution: { findUnique: jest.fn().mockResolvedValue(null) },
    sessionReservation: { findUnique: jest.fn().mockResolvedValue(null) },
    trialSession: { findFirst: jest.fn().mockResolvedValue(null) },
    subscription: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    teacherRatePolicyEvent: { findMany: jest.fn().mockResolvedValue([]) },
    academyTeacherRate: {
      findMany: jest.fn().mockResolvedValue(
        academyRate ? [{ ...academyRate, effectiveFrom: start }] : [],
      ),
    },
    payrollLedger: { createMany: jest.fn().mockResolvedValue({ count: academyRate ? 1 : 0 }) },
    report: { update: jest.fn().mockResolvedValue({ id: report.id }) },
  };
  return tx as unknown as Prisma.TransactionClient;
}

test("settles an approved session with an academy-default source snapshot", async () => {
  const tx = settlementTransaction({ id: "academy-rate-1", hourlyRateMinor: 10000, currency: "EGP" });

  await settleApprovedReport(tx, report);

  expect(tx.payrollLedger.createMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: [
        expect.objectContaining({
          teacherRateId: null,
          academyDefaultTeacherRateId: "academy-rate-1",
          rateSource: "ACADEMY_DEFAULT",
          amountMinor: 10000,
          hourlyRateSnapshotMinor: 10000,
        }),
      ],
      skipDuplicates: true,
    }),
  );
  expect(tx.report.update).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: report.id } }),
  );
});

test("a missing applicable rate writes no credit or settlement marker", async () => {
  const tx = settlementTransaction(null);

  await expect(settleApprovedReport(tx, report)).rejects.toMatchObject({ code: "NO_TEACHER_RATE" });

  expect(tx.payrollLedger.createMany).not.toHaveBeenCalled();
  expect(tx.report.update).not.toHaveBeenCalled();
});
