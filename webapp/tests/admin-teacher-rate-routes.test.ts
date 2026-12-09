import { POST } from "../app/api/admin/teacher-rates/route";
import { requireApiRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";

// Batch 5 D2: these tests cover the route logic after a confirmed password (step-up allowed).
jest.mock("../lib/auth/step-up", () => ({ requireSensitiveStepUp: jest.fn().mockResolvedValue(null) }));
jest.mock("../lib/dal", () => ({ requireApiRoles: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    teacher: { findFirst: jest.fn() },
    teacherRate: { findFirst: jest.fn(), create: jest.fn() },
    $transaction: jest.fn(),
  },
}));

const mockedRequireApiRoles = jest.mocked(requireApiRoles);
const mockedTeacherFindFirst = jest.mocked(prisma.teacher.findFirst);
const mockedTransaction = jest.mocked(prisma.$transaction);

beforeEach(() => {
  jest.clearAllMocks();
});

const teacherId = "11111111-1111-4111-8111-111111111111";
const admin = { id: "22222222-2222-4222-8222-222222222222", academyId: "33333333-3333-4333-8333-333333333333", role: "ADMIN" };
const input = {
  teacherId,
  hourlyRateMinor: 12500,
  currency: "EGP",
  effectiveFrom: "2026-11-30T00:00:00.000Z",
};

function request() {
  return new Request("http://localhost/api/admin/teacher-rates", {
    method: "POST",
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

test("admin custom-rate creation writes its policy event in the same transaction", async () => {
  mockedRequireApiRoles.mockResolvedValue({ user: admin, error: null } as never);
  mockedTeacherFindFirst.mockResolvedValue({ id: teacherId } as never);
  const tx = {
    teacherRate: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: "rate-1", ...input }) },
    teacherRatePolicyEvent: { create: jest.fn().mockResolvedValue({ id: "event-1" }) },
  };
  mockedTransaction.mockImplementation(async (operation) => {
    if (typeof operation !== "function") throw new Error("Expected interactive transaction");
    return operation(tx as never);
  });

  const response = await POST(request());

  expect(response.status).toBe(201);
  expect(mockedTransaction).toHaveBeenCalledTimes(1);
  expect(tx.teacherRatePolicyEvent.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        academyId: admin.academyId,
        teacherId,
        policyType: "CUSTOM",
        teacherRateId: "rate-1",
        createdById: admin.id,
      }),
    }),
  );
});

test("rejects a teacher outside the requesting academy before writing rates", async () => {
  mockedRequireApiRoles.mockResolvedValue({ user: admin, error: null } as never);
  mockedTeacherFindFirst.mockResolvedValue(null as never);

  const response = await POST(request());

  expect(response.status).toBe(404);
  expect(mockedTransaction).not.toHaveBeenCalled();
});
