import { getMessagingProvider } from "../lib/messaging/provider";
jest.mock("../lib/messaging/provider", () => ({ getMessagingProvider: jest.fn() }));
jest.mock("bcrypt", () => ({ __esModule: true, default: { hash: jest.fn().mockResolvedValue("hashed-password") } }));
jest.mock("../lib/dal", () => ({
  requireApiRoles: jest.fn(),
  requireApiRole: jest.fn(),
}));
jest.mock("../lib/payroll/rates", () => ({ createCustomTeacherRate: jest.fn() }));
jest.mock("../lib/credentials", () => ({ generateTemporaryPassword: () => "Temporary123!" }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    user: { create: jest.fn() },
    teacher: { findFirst: jest.fn() },
    academy: { findUnique: jest.fn() },
    notificationJob: { createMany: jest.fn() },
  },
}));

import { POST as createProfile } from "../app/api/admin/profiles/route";
import { POST as approveTeacher } from "../app/api/admin/teachers/[id]/approve/route";
import { requireApiRole, requireApiRoles } from "../lib/dal";
import { createCustomTeacherRate } from "../lib/payroll/rates";
import { prisma } from "../lib/prisma";

const admin = { id: "admin-1", academyId: "academy-1", role: "ADMIN" as const };
const teacherId = "11111111-1111-4111-8111-111111111111";

function request(path: string, body: unknown) {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requireApiRoles).mockResolvedValue({ user: admin, error: null } as never);
  jest.mocked(requireApiRole).mockResolvedValue({ user: admin, error: null } as never);
  jest.mocked(prisma.$transaction).mockImplementation(async (operation) => {
    if (typeof operation !== "function") throw new Error("Expected interactive transaction");
    const tx = {
      user: {
        create: jest.fn().mockResolvedValue({
          id: "user-1",
          username: "teacher",
          displayName: "Teacher",
          role: "TEACHER",
          isActive: true,
          teacherProfile: { id: teacherId },
        }),
        update: jest.fn(),
      },
      teacher: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      notificationJob: { createMany: jest.fn() },
    };
    return operation(tx as never);
  });
});

test("Admin can create an approved teacher without a custom rate to use the academy default", async () => {
  const response = await createProfile(
    request("/api/admin/profiles?type=teacher", {
      username: "teacher",
      displayName: "Teacher",
      password: "A-long-temporary-password",
    }),
  );

  expect(response.status).toBe(201);
  expect(createCustomTeacherRate).not.toHaveBeenCalled();
});

test("Admin can approve a pending teacher without a custom rate", async () => {
  jest.mocked(prisma.teacher.findFirst).mockResolvedValue({
    id: teacherId,
    approvalStatus: "PENDING",
    user: { id: "user-1", username: "teacher", phone: null },
  } as never);
  jest.mocked(prisma.academy.findUnique).mockResolvedValue({ name: "Academy" } as never);
  jest.mocked(getMessagingProvider).mockReturnValue({
    sendCredentials: jest.fn().mockResolvedValue({ ok: true }),
  } as never);

  const response = await approveTeacher(
    request(`/api/admin/teachers/${teacherId}/approve`, {}),
    { params: Promise.resolve({ id: teacherId }) },
  );

  expect(response.status).toBe(200);
  expect(createCustomTeacherRate).not.toHaveBeenCalled();
});

test("Admin teacher creation rejects an invalid supplied custom rate", async () => {
  const response = await createProfile(
    request("/api/admin/profiles?type=teacher", {
      username: "teacher",
      displayName: "Teacher",
      password: "A-long-temporary-password",
      rate: { hourlyRateMinor: 0, currency: "EGP", effectiveFrom: "2026-11-30T00:00:00.000Z" },
    }),
  );

  expect(response.status).toBe(400);
});

test("Supervisor cannot submit a custom rate when creating a teacher", async () => {
  const supervisor = { id: "supervisor-1", academyId: "academy-1", role: "SUPERVISOR" as const };
  jest.mocked(requireApiRoles).mockResolvedValue({ user: supervisor, error: null } as never);

  const response = await createProfile(
    request("/api/admin/profiles?type=teacher", {
      username: "teacher",
      displayName: "Teacher",
      password: "A-long-temporary-password",
      rate: { hourlyRateMinor: 10000, currency: "EGP", effectiveFrom: "2026-11-30T00:00:00.000Z" },
    }),
  );

  expect(response.status).toBe(403);
  expect(prisma.$transaction).not.toHaveBeenCalled();
});
