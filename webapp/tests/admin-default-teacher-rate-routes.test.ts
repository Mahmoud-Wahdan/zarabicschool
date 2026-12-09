import { existsSync } from "node:fs";
import { join } from "node:path";
import { requireApiRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";

// Batch 5 D2: these tests cover the route logic after a confirmed password (step-up allowed).
jest.mock("../lib/auth/step-up", () => ({ requireSensitiveStepUp: jest.fn().mockResolvedValue(null) }));
jest.mock("../lib/dal", () => ({ requireApiRoles: jest.fn() }));
jest.mock("../lib/prisma", () => ({
  prisma: {
    academyTeacherRate: { create: jest.fn(), findFirst: jest.fn() },
    teacherRatePolicyEvent: { create: jest.fn(), findFirst: jest.fn() },
    teacher: { findFirst: jest.fn() },
  },
}));

const mockedRequireApiRoles = jest.mocked(requireApiRoles);
const mockedDefaultRate = jest.mocked(prisma.academyTeacherRate);
const mockedPolicyEvent = jest.mocked(prisma.teacherRatePolicyEvent);
const mockedTeacherFindFirst = jest.mocked(prisma.teacher.findFirst);
const admin = { id: "22222222-2222-4222-8222-222222222222", academyId: "33333333-3333-4333-8333-333333333333", role: "ADMIN" };
const teacherId = "11111111-1111-4111-8111-111111111111";
const effectiveFrom = "2026-11-30T00:00:00.000Z";

beforeEach(() => {
  jest.clearAllMocks();
  mockedRequireApiRoles.mockResolvedValue({ user: admin, error: null } as never);
});

function makeRequest(url: string, body: unknown) {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("admin can append an academy default rate with its explicit effective date", async () => {
  expect(existsSync(join(process.cwd(), "app/api/admin/teacher-rates/default/route.ts"))).toBe(true);
  const { POST } = await import("../app/api/admin/teacher-rates/default/route");
  mockedDefaultRate.findFirst.mockResolvedValue(null as never);
  mockedDefaultRate.create.mockResolvedValue({
    id: "default-rate-1",
    academyId: admin.academyId,
    hourlyRateMinor: 10000,
    currency: "EGP",
    effectiveFrom: new Date(effectiveFrom),
  } as never);

  const response = await POST(makeRequest("/api/admin/teacher-rates/default", {
    hourlyRateMinor: 10000,
    currency: "EGP",
    effectiveFrom,
  }));

  expect(response.status).toBe(201);
  expect(mockedDefaultRate.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        academyId: admin.academyId,
        hourlyRateMinor: 10000,
        currency: "EGP",
        effectiveFrom: new Date(effectiveFrom),
        createdById: admin.id,
      }),
    }),
  );
});

test("return-to-default policy requires a default rate effective at the requested instant", async () => {
  expect(existsSync(join(process.cwd(), "app/api/admin/teacher-rates/policy/route.ts"))).toBe(true);
  const { POST } = await import("../app/api/admin/teacher-rates/policy/route");
  mockedTeacherFindFirst.mockResolvedValue({ id: teacherId } as never);
  mockedDefaultRate.findFirst.mockResolvedValue(null as never);

  const response = await POST(makeRequest("/api/admin/teacher-rates/policy", { teacherId, effectiveFrom }));

  expect(response.status).toBe(409);
  expect(mockedPolicyEvent.create).not.toHaveBeenCalled();
});

test("supervisors cannot append payroll rates or policy events", async () => {
  const defaultRouteExists = existsSync(join(process.cwd(), "app/api/admin/teacher-rates/default/route.ts"));
  expect(defaultRouteExists).toBe(true);
  if (!defaultRouteExists) return;
  const { POST: createDefault } = await import("../app/api/admin/teacher-rates/default/route");
  mockedRequireApiRoles.mockResolvedValue({
    user: null,
    error: new Response(null, { status: 403 }),
  } as never);

  const response = await createDefault(makeRequest("/api/admin/teacher-rates/default", {
    hourlyRateMinor: 10000,
    currency: "EGP",
    effectiveFrom,
  }));

  expect(response.status).toBe(403);
  expect(mockedDefaultRate.create).not.toHaveBeenCalled();
});
