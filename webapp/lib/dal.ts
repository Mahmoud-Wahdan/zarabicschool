import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";

import { authOptions } from "./auth";
import { authPagePath, REQUEST_PATH_HEADER } from "./auth/callback-url";
import { isSessionVersionCurrent } from "./auth/session-version";
import { prisma } from "./prisma";

import { studentPaysForSelf } from "./guards/finance-access";
export type AuthUser = {
  id: string;
  academyId: string;
  username: string;
  displayName: string;
  role: "ADMIN" | "SUPERVISOR" | "TEACHER" | "STUDENT" | "GUARDIAN";
  timezone: string;
  mustChangePassword: boolean;
  sessionVersion: number;
};

/** The validated signed-in user's id from `getAuthSession()`. */
export const getSessionUserId = cache(async (): Promise<string | null> => (await getAuthSession())?.id ?? null);


export const getAuthSession = cache(async (): Promise<AuthUser | null> => {
  const session = await getServerSession(authOptions);
  const id = session?.user?.id;
  if (!id) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      academyId: true,
      username: true,
      displayName: true,
      role: true,
      isActive: true,
      timezone: true,
      mustChangePassword: true,
      sessionVersion: true,
    },
  });

  if (!user || !user.isActive) return null;
  if (!isSessionVersionCurrent(session.user.sessionVersion, user.sessionVersion)) return null;
  return user;
});

/**
 * The page being opened, forwarded by the proxy. A cookie the proxy accepts can still be
 * rejected here (revoked sessionVersion, deactivated user, or a password change the
 * database requires but the cookie does not know yet); the reader must still come back
 * to this page afterwards (WhatsApp links). `authPagePath` drops anything unsafe.
 */
async function requestedPath(): Promise<string | null> {
  return (await headers()).get(REQUEST_PATH_HEADER);
}

export async function requireRole(role: AuthUser["role"]): Promise<AuthUser> {
  const user = await getAuthSession();
  const locale = await getLocale();
  if (!user) redirect(authPagePath(locale, "login", await requestedPath()));
  if (user.mustChangePassword) redirect(authPagePath(locale, "change-password", await requestedPath()));
  if (user.role !== role) redirect(`/${locale}/${user.role.toLowerCase()}`);
  return user;
}

export async function requireRoles(roles: AuthUser["role"][]): Promise<AuthUser> {
  const user = await getAuthSession();
  const locale = await getLocale();
  if (!user) redirect(authPagePath(locale, "login", await requestedPath()));
  if (user.mustChangePassword) redirect(authPagePath(locale, "change-password", await requestedPath()));
  if (!roles.includes(user.role)) redirect(`/${locale}/${user.role.toLowerCase()}`);
  return user;
}

export async function requireApiRole(role: AuthUser["role"]) {
  const user = await getAuthSession();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication is required." } },
        { status: 401 },
      ),
    };
  }
  if (user.mustChangePassword) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "MUST_CHANGE_PASSWORD", message: "Change your password before using the platform." } },
        { status: 403 },
      ),
    };
  }
  if (user.role !== role) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "You do not have access to this resource." } },
        { status: 403 },
      ),
    };
  }
  return { user, error: null };
}

export async function requireApiRoles(roles: AuthUser["role"][]) {
  const user = await getAuthSession();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Authentication is required." } },
        { status: 401 },
      ),
    };
  }
  if (user.mustChangePassword) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "MUST_CHANGE_PASSWORD", message: "Change your password before using the platform." } },
        { status: 403 },
      ),
    };
  }
  if (!roles.includes(user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "You do not have access to this resource." } },
        { status: 403 },
      ),
    };
  }
  return { user, error: null };
}

/**
 * Finance wall (owner, 2026-10-18 — CONTEXT §12/§21.6): a student WITH a guardian
 * has NO finance access at all — pages/APIs must treat them as blocked (403/404)
 * and the invoices nav item is hidden. An adult student without a guardian pays
 * for himself. Cached per request.
 */
export const studentFinanceBlocked = cache(async (userId: string): Promise<boolean> => {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: { guardianId: true, isAdult: true },
  });
  // B5: the single rule in lib/guards/finance-access.ts (adult AND no guardian).
  return student !== null && !studentPaysForSelf(student);
});