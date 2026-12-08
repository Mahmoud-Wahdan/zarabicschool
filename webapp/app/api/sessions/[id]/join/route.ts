import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";

import { routing, type AppLocale } from "../../../../../i18n/routing";
import { getAuthSession, requireApiRoles } from "../../../../../lib/dal";
import { prisma } from "../../../../../lib/prisma";
import { allowRequest } from "../../../../../lib/rate-limit";
import { getJoinWindowMinutes } from "../../../../../lib/sessions/join-window";
import { platformUrl } from "../../../../../lib/config/platform-url";
import { validateZoomUrl } from "../../../../../lib/validation/zoom-url";
import { isUuidParam } from "../../../../../lib/request";
import { logEvent } from "../../../../../lib/observability/logger";

// I-1 (owner, 2026-10-27): this URL is opened from WhatsApp in a browser. Browsers
// (Accept: text/html) are redirected to readable pages on the PUBLIC origin
// (APP_PUBLIC_URL, never the internal request host); API callers keep the JSON codes.
function wantsHtml(request: Request): boolean {
  return (request.headers.get("accept") ?? "").includes("text/html");
}

// Locale for the pages this route redirects to: the next-intl cookie, else the browser's
// Accept-Language (next-intl sets no cookie while the page locale matches the browser
// language, so an English browser usually has none), else the default.
function requestLocale(request: Request): AppLocale {
  const match = /(?:^|;\s*)NEXT_LOCALE=(ar|en)(?:;|$)/.exec(request.headers.get("cookie") ?? "");
  if (match) return match[1] as AppLocale;
  const preferred = (request.headers.get("accept-language") ?? "")
    .split(",")
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(";");
      const q = Number(params.find((param) => param.trim().startsWith("q="))?.trim().slice(2) ?? 1);
      return { language: tag.split("-")[0].toLowerCase(), q: Number.isFinite(q) ? q : 0, index };
    })
    .filter((entry) => entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
    .find((entry) => (routing.locales as readonly string[]).includes(entry.language));
  return (preferred?.language as AppLocale | undefined) ?? routing.defaultLocale;
}

function publicRedirect(request: Request, path: string) {
  return NextResponse.redirect(platformUrl(path) ?? new URL(path, request.url).toString());
}

function joinError(request: Request, status: number, code: string, message: string) {
  if (wantsHtml(request)) {
    return publicRedirect(request, `/${requestLocale(request)}/join-status?reason=${encodeURIComponent(code)}`);
  }
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const requestId = randomUUID();
  const requestStartedAt = Date.now();
  const { id } = await params;
  const wantsHost = new URL(request.url).searchParams.get("host") === "1";
  const { user, error } = await requireApiRoles(["ADMIN", "SUPERVISOR", "TEACHER", "STUDENT", "GUARDIAN"]);
  // A signed-out reader goes to the login page and comes back to this session.
  // A reader who must change the password first goes there and then comes back (the
  // proxy does not guard /api, so this route sends them on itself).
  const authPage = error?.status === 401 ? "login" : error && (await getAuthSession())?.mustChangePassword ? "change-password" : null;
  if (authPage) {
    const login = new URLSearchParams();
    if (isUuidParam(id)) login.set("callbackUrl", `/api/sessions/${id}/join${wantsHost ? "?host=1" : ""}`);
    const query = login.toString();
    return publicRedirect(request, `/${requestLocale(request)}/${authPage}${query ? `?${query}` : ""}`);
  }
  if (error) return error;
  if (!allowRequest(`join:${user.id}`, 30, 60 * 1000)) {
    return joinError(request, 429, "RATE_LIMITED", "Too many join attempts. Try again later.");
  }
  // Same generic 404 as an unknown session (never a 500, never an existence oracle).
  if (!isUuidParam(id)) return joinError(request, 404, "NOT_FOUND", "Session not found.");
  const isOperator = user.role === "ADMIN" || user.role === "SUPERVISOR";
  // D45 (owner, 2026-10-27, reverses D32): the host link is for the Admin and the
  // Supervisor only. Everyone else asking for it is answered with the same 404 as for
  // any unknown session, so the existence of a host link is never leaked.
  if (wantsHost && !isOperator) {
    return joinError(request, 404, "NOT_FOUND", "Session not found.");
  }
  const session = await prisma.session.findFirst({
    where: {
      id,
      academyId: user.academyId,
      status: "SCHEDULED",
      // Role scoping mirrors the list route (top-level conditional spreads): the empty
      // OR entry used previously (`OR: [...(operator ? [{}] : [])]`) matches nothing in
      // Prisma's query compiler, which silently broke Admin/Supervisor joins.
      ...(user.role === "TEACHER" ? { teacher: { userId: user.id } } : {}),
      ...(user.role === "STUDENT" ? { students: { some: { student: { userId: user.id } } } } : {}),
      ...(user.role === "GUARDIAN" ? { students: { some: { student: { guardian: { userId: user.id } } } } } : {}),
    },
    select: { id: true, zoomJoinUrl: true, zoomHostUrl: true, scheduledStart: true, scheduledEnd: true },
  });
  if (!session) return joinError(request, 404, "NOT_FOUND", "Session not found.");
  if (!isOperator) {
    // Join window (D4): opens the Admin-set number of minutes before the scheduled
    // start (default 30), closes at the scheduled end. Admin/Supervisor are exempt.
    const windowMinutes = await getJoinWindowMinutes(user.academyId);
    const now = Date.now();
    if (now < session.scheduledStart.getTime() - windowMinutes * 60 * 1000) {
      return joinError(request, 403, "JOIN_NOT_YET_OPEN", `The session join opens ${windowMinutes} minutes before the scheduled start.`);
    }
    if (now > session.scheduledEnd.getTime()) {
      return joinError(request, 403, "JOIN_WINDOW_CLOSED", "The session join window has closed.");
    }
  }
  // The plain URL gives everyone (the teacher included, D45) the join link.
  const targetUrl = wantsHost ? session.zoomHostUrl : session.zoomJoinUrl;
  if (!targetUrl) {
    return joinError(request, 404, "NO_HOST_LINK", "This session has no host link stored.");
  }
  // Format check of the stored link (covers legacy non-conforming links) — never echo the link.
  if (!validateZoomUrl(targetUrl).ok) {
    return joinError(request, 409, "INVALID_ZOOM_URL", "The stored session link does not have a valid Zoom format. Ask an Admin to replace it.");
  }
  // Click evidence (CONTEXT §6 safeguard 5): a row per click with session/user/time only.
  // A failed insert must not block the redirect and must never disclose the link.
  try {
    await prisma.sessionJoinClick.create({ data: { academyId: user.academyId, sessionId: session.id, userId: user.id } });
  } catch (cause) {
    logEvent({
      level: "WARN",
      event: "api.session_join.audit_write_failed",
      requestId,
      route: "/api/sessions/:id/join",
      method: "GET",
      status: 307,
      durationMs: Date.now() - requestStartedAt,
      errorCategory: "database",
      databaseErrorCategory: "unknown",
      cause,
    });
  }
  return NextResponse.redirect(targetUrl);
}
