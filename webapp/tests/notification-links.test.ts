/**
 * WhatsApp links → correct page → back to that page after sign-in or a required
 * password change (handoff 2026-12-03 continuation). Fully mocked: no database.
 */
import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { getToken } from "next-auth/jwt";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { GET as joinGET } from "../app/api/sessions/[id]/join/route";
import { REQUEST_PATH_HEADER } from "../lib/auth/callback-url";
import { requireRole, requireRoles } from "../lib/dal";
import { prisma } from "../lib/prisma";
import { proxy } from "../proxy";

let routedRequest: NextRequest | null = null;
jest.mock("next-auth", () => ({ getServerSession: jest.fn() }));
jest.mock("next-auth/jwt", () => ({ getToken: jest.fn() }));
jest.mock("next-intl/middleware", () => () => (req: NextRequest) => {
  routedRequest = req;
  return new Response(null);
});
jest.mock("next-intl/server", () => ({ getLocale: async () => "ar" }));
jest.mock("next/headers", () => ({ headers: jest.fn() }));
jest.mock("next/navigation", () => ({
  redirect: jest.fn((to: string) => {
    throw new Error(`REDIRECT:${to}`);
  }),
}));
jest.mock("../i18n/routing", () => ({ routing: { locales: ["ar", "en"], defaultLocale: "ar" } }));
jest.mock("../lib/auth", () => ({ authOptions: {} }));
jest.mock("../lib/prisma", () => ({ prisma: { user: { findUnique: jest.fn() } } }));

const SESSION_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const REPORT_PATH = `/ar/teacher/sessions/${SESSION_ID}/report`;

const storedUser = {
  id: "user-1",
  academyId: "academy-1",
  username: "teacher1",
  displayName: "Teacher",
  role: "TEACHER" as const,
  isActive: true,
  timezone: "Africa/Cairo",
  mustChangePassword: false,
  sessionVersion: 2,
};

beforeEach(() => {
  jest.clearAllMocks();
  routedRequest = null;
  process.env.APP_PUBLIC_URL = "https://app.example.test";
});

describe("proxy forwards the requested page to server guards", () => {
  test("a signed-in page request carries its path and query, without the RSC cache-buster", async () => {
    jest.mocked(getToken).mockResolvedValue({ role: "TEACHER" } as never);
    await proxy(new NextRequest(`http://localhost${REPORT_PATH}?tab=notes&_rsc=abc123`));
    expect(routedRequest?.headers.get(REQUEST_PATH_HEADER)).toBe(`${REPORT_PATH}?tab=notes`);
  });

  test("a spoofed incoming header is replaced", async () => {
    jest.mocked(getToken).mockResolvedValue({ role: "GUARDIAN" } as never);
    await proxy(new NextRequest("http://localhost/en/guardian", { headers: { [REQUEST_PATH_HEADER]: "/en/admin/payroll" } }));
    expect(routedRequest?.headers.get(REQUEST_PATH_HEADER)).toBe("/en/guardian");
  });
});

describe("server guards keep the WhatsApp destination", () => {
  function requestPath(value: string | null) {
    jest.mocked(headers).mockResolvedValue(new Headers(value ? { [REQUEST_PATH_HEADER]: value } : {}) as never);
  }

  test("a revoked session (valid cookie, bumped sessionVersion) returns to the page after sign-in", async () => {
    requestPath(REPORT_PATH);
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", sessionVersion: 1 } } as never);
    jest.mocked(prisma.user.findUnique).mockResolvedValue(storedUser as never);
    await expect(requireRole("TEACHER")).rejects.toThrow(`REDIRECT:/ar/login?callbackUrl=${encodeURIComponent(REPORT_PATH)}`);
  });

  test("a database-required password change returns to the page afterwards", async () => {
    requestPath("/ar/admin/trials");
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", sessionVersion: 2 } } as never);
    jest.mocked(prisma.user.findUnique).mockResolvedValue({ ...storedUser, role: "SUPERVISOR", mustChangePassword: true } as never);
    await expect(requireRoles(["ADMIN", "SUPERVISOR"])).rejects.toThrow(
      `REDIRECT:/ar/change-password?callbackUrl=${encodeURIComponent("/ar/admin/trials")}`,
    );
  });

  test("an unsafe forwarded value is dropped (no open redirect)", async () => {
    requestPath("https://evil.example/phish");
    jest.mocked(getServerSession).mockResolvedValue(null as never);
    await expect(requireRole("GUARDIAN")).rejects.toThrow("REDIRECT:/ar/login");
    expect(jest.mocked(redirect).mock.calls[0][0]).toBe("/ar/login");
  });

  test("without a forwarded path the guard still signs in to the plain login page", async () => {
    requestPath(null);
    jest.mocked(getServerSession).mockResolvedValue(null as never);
    await expect(requireRole("STUDENT")).rejects.toThrow("REDIRECT:/ar/login");
    expect(jest.mocked(redirect).mock.calls[0][0]).toBe("/ar/login");
  });
});

describe("WhatsApp join link", () => {
  function joinRequest() {
    return new Request(`https://app.example.test/api/sessions/${SESSION_ID}/join`, {
      headers: { accept: "text/html", cookie: "NEXT_LOCALE=en" },
    });
  }

  test("signed out → login page that returns to the join link", async () => {
    jest.mocked(getServerSession).mockResolvedValue(null as never);
    const response = await joinGET(joinRequest(), { params: Promise.resolve({ id: SESSION_ID }) });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `https://app.example.test/en/login?callbackUrl=${encodeURIComponent(`/api/sessions/${SESSION_ID}/join`)}`,
    );
  });

  test.each([
    ["en-US,en;q=0.9", "en"],
    ["ar-EG,ar;q=0.9,en;q=0.5", "ar"],
    ["fr-FR,fr;q=0.9,en;q=0.8", "en"],
    ["de-DE", "ar"],
  ])("without a locale cookie, Accept-Language %s picks /%s (next-intl sets no cookie when they agree)", async (acceptLanguage, locale) => {
    jest.mocked(getServerSession).mockResolvedValue(null as never);
    const request = new Request(`https://app.example.test/api/sessions/${SESSION_ID}/join`, {
      headers: { accept: "text/html", "accept-language": acceptLanguage },
    });
    const response = await joinGET(request, { params: Promise.resolve({ id: SESSION_ID }) });
    expect(new URL(response.headers.get("location")!).pathname).toBe(`/${locale}/login`);
  });

  test("signed in but a password change is required → change-password page that returns to the join link", async () => {
    jest.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", sessionVersion: 2 } } as never);
    jest.mocked(prisma.user.findUnique).mockResolvedValue({ ...storedUser, mustChangePassword: true } as never);
    const response = await joinGET(joinRequest(), { params: Promise.resolve({ id: SESSION_ID }) });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      `https://app.example.test/en/change-password?callbackUrl=${encodeURIComponent(`/api/sessions/${SESSION_ID}/join`)}`,
    );
  });
});
