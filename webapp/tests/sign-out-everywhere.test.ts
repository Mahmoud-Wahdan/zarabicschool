/**
 * Sign out of all devices (owner directive 2026-12-06 §6): any signed-in user can end
 * every session of their own account. The sessionVersion bump invalidates every JWT
 * (lib/dal compares it on each request) and a SESSIONS_REVOKED audit event is recorded.
 */
import { POST } from "../app/api/auth/sessions/revoke-all/route";
import { requireApiRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";

jest.mock("../lib/dal", () => ({ requireApiRoles: jest.fn() }));
jest.mock("../lib/request", () => ({
  requireSameOrigin: (request: Request) => (request.headers.get("origin") === "https://evil.test" ? new Response(null, { status: 403 }) : null),
}));
jest.mock("../lib/prisma", () => {
  const tx = { user: { updateMany: jest.fn() }, userSecurityEvent: { create: jest.fn() } };
  return { prisma: { $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)), tx } };
});

const tx = (prisma as unknown as { tx: { user: { updateMany: jest.Mock }; userSecurityEvent: { create: jest.Mock } } }).tx;
const user = { id: "user-1", academyId: "academy-1", role: "TEACHER", sessionVersion: 4 };
const request = (origin = "http://localhost") => new Request("http://localhost/api/auth/sessions/revoke-all", { method: "POST", headers: { origin } });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(requireApiRoles).mockResolvedValue({ user, error: null } as never);
  tx.user.updateMany.mockResolvedValue({ count: 1 });
});

test("bumps the caller's own session version and records the audit event", async () => {
  const response = await POST(request());
  expect(response.status).toBe(200);
  expect(requireApiRoles).toHaveBeenCalledWith(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  expect(tx.user.updateMany).toHaveBeenCalledWith({
    where: { id: "user-1", academyId: "academy-1", isActive: true },
    data: { sessionVersion: { increment: 1 } },
  });
  expect(tx.userSecurityEvent.create).toHaveBeenCalledWith({
    data: { academyId: "academy-1", actorUserId: "user-1", targetUserId: "user-1", action: "SESSIONS_REVOKED" },
  });
});

test("a cross-origin request is refused before anything changes", async () => {
  const response = await POST(request("https://evil.test"));
  expect(response.status).toBe(403);
  expect(tx.user.updateMany).not.toHaveBeenCalled();
});

test("an unauthenticated caller gets the guard's error", async () => {
  jest.mocked(requireApiRoles).mockResolvedValue({ user: null, error: new Response(null, { status: 401 }) } as never);
  const response = await POST(request());
  expect(response.status).toBe(401);
  expect(tx.user.updateMany).not.toHaveBeenCalled();
});
