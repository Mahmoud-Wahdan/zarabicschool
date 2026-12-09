import { NextRequest, NextResponse } from "next/server";
import { getToken, type JWT } from "next-auth/jwt";
import createMiddleware from "next-intl/middleware";

import { routing } from "./i18n/routing";
import { authPagePath, REQUEST_PATH_HEADER } from "./lib/auth/callback-url";
import { ACTIVITY_COOKIE, IDLE_LIMIT_MS, activityCookieValue, isIdleExpired, isPassiveRequest, readActivity } from "./lib/auth/idle";
import { allowRequest } from "./lib/rate-limit";
import { getClientIp } from "./lib/request";

const handleI18nRouting = createMiddleware(routing);

const roleRoutes = new Map<string, string[]>([
  ["/admin", ["ADMIN"]],
  ["/supervisor", ["SUPERVISOR"]],
  ["/teacher", ["TEACHER"]],
  ["/student", ["STUDENT"]],
  ["/guardian", ["GUARDIAN"]],
]);

function splitLocale(pathname: string) {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return { locale, rest: "/" };
    if (pathname.startsWith(`/${locale}/`)) {
      return { locale, rest: pathname.slice(locale.length + 1) };
    }
  }
  return { locale: null, rest: pathname };
}

function localizedUrl(path: string, locale: string, base: URL) {
  return new URL(`/${locale}${path === "/" ? "" : path}`, base);
}

/**
 * Content-Security-Policy for pages (G-A02-1, 2026-10-29), the Next.js nonce pattern
 * (node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md): a fresh
 * nonce per request, which Next.js puts on its own scripts, so no inline or injected
 * script runs without it. Styles keep 'unsafe-inline' (React style attributes; a nonce
 * there would switch it off). CSP_REPORT_ONLY=1 sends it as Report-Only instead.
 */
function contentSecurityPolicy(nonce: string) {
  const dev = process.env.NODE_ENV === "development";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' https://res.cloudinary.com https://api.cloudinary.com blob:",
    "font-src 'self' data:",
    process.env.GTM_CONTAINER_ID
      ? "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com"
      : "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

function cspHeaderName() {
  return process.env.CSP_REPORT_ONLY === "1" ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";
}

/** Router prefetches fetch RSC data the browser never renders as a document. */
function isPrefetch(req: NextRequest) {
  return req.headers.has("next-router-prefetch") || req.headers.get("purpose") === "prefetch";
}

/** Locale routing with the CSP on the request (Next.js reads the nonce there) and on the response.
 *  `destination` (the localized path + query) is forwarded for the server guards. */
function routeWithCsp(req: NextRequest, destination: string) {
  // next-intl answers a path that is not valid percent-encoding with a bare
  // NextResponse.next() that drops our request headers, so the page would render
  // without the nonce under a policy that requires it. Refuse such paths here.
  try {
    decodeURI(req.nextUrl.pathname);
  } catch {
    return new NextResponse("Bad Request", { status: 400 });
  }
  const headers = new Headers(req.headers);
  headers.set(REQUEST_PATH_HEADER, destination);
  if (isPrefetch(req)) return handleI18nRouting(new NextRequest(req, { headers }));
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce);
  const header = cspHeaderName();
  headers.set(header, policy);
  headers.set("x-csp-nonce", nonce);
  const response = handleI18nRouting(new NextRequest(req, { headers }));
  response.headers.set(header, policy);
  return response;
}

function rolesForRoute(rest: string): string[] | undefined {
  if (["/notifications", "/announcements", "/account"].includes(rest)) return ["ADMIN", "SUPERVISOR", "TEACHER", "GUARDIAN", "STUDENT"];
  if (rest === "/admin/applications" || rest.startsWith("/admin/applications/")) {
    // Batch 5 B5-15 (Q11): Supervisors review applications; the pages hide Teacher hiring from them.
    return ["ADMIN", "SUPERVISOR"];
  }
  if (
    rest === "/admin/users" ||
    rest === "/admin/trials" || rest.startsWith("/admin/trials/") ||
    rest === "/admin/students" || rest.startsWith("/admin/students/") ||
    rest === "/admin/guardians" || rest.startsWith("/admin/guardians/") ||
    rest === "/admin/teachers" || rest.startsWith("/admin/teachers/") ||
    rest === "/admin/subjects" || rest.startsWith("/admin/subjects/")
    || rest === "/admin/assignments" || rest.startsWith("/admin/assignments/")
    || rest === "/admin/enrollments" || rest.startsWith("/admin/enrollments/")
    || rest === "/admin/sessions" || rest.startsWith("/admin/sessions/")
    // S-16 (D91): the teacher schedule board is operational (no money fields).
    || rest === "/admin/schedule" || rest.startsWith("/admin/schedule/")
    // Analytics (owner, 2026-10-31): operational charts; the page hides revenue from the Supervisor.
    || rest === "/admin/analytics" || rest.startsWith("/admin/analytics/")
    // Phase 7 (owner, 2026-10-26): complaints, evaluation summaries and
    // announcements are handled by Admin AND Supervisor (pages re-check the role).
    || rest === "/admin/complaints" || rest.startsWith("/admin/complaints/")
    || rest === "/admin/evaluations" || rest.startsWith("/admin/evaluations/")
    || rest === "/admin/announcements" || rest.startsWith("/admin/announcements/")
  ) {
    return ["ADMIN", "SUPERVISOR"];
  }
  return roleRoutes.get(`/${rest.split("/")[1] ?? ""}`);
}

const SESSION_COOKIES = ["next-auth.session-token", "__Secure-next-auth.session-token"].flatMap((name) => [name, ...[0, 1, 2, 3].map((index) => `${name}.${index}`)]);

/** Signs the session out in the browser (idle timeout): the session cookies and the activity marker. */
function clearSession(response: NextResponse) {
  for (const name of [...SESSION_COOKIES, ACTIVITY_COOKIE]) response.cookies.delete(name);
  return response;
}

/**
 * Batch 5 B5-16 (owner Q13): idle timeout for Admin (30 min) and Supervisor (60 min), decided here on every
 * request. Real requests refresh the signed activity marker; passive polling does not (lib/auth/idle.ts).
 */
function idlePolicy(req: NextRequest, token: JWT | null) {
  const secret = process.env.NEXTAUTH_SECRET;
  const role = typeof token?.role === "string" ? token.role : "";
  // The user id lives in `sub` (lib/auth.ts session callback).
  const userId = typeof token?.sub === "string" ? token.sub : "";
  if (!secret || !token || !userId || !IDLE_LIMIT_MS[role]) return { expired: false, refresh: null as string | null };
  const now = Date.now();
  const lastActivity = readActivity(req.cookies.get(ACTIVITY_COOKIE)?.value, userId, secret);
  const expired = isIdleExpired({ role, issuedAtSeconds: typeof token.iat === "number" ? token.iat : undefined, lastActivity, now });
  const refresh = !expired && !isPassiveRequest(req.nextUrl.pathname) ? activityCookieValue(userId, new Date(now), secret) : null;
  return { expired, refresh };
}

function withActivity(response: NextResponse, refresh: string | null) {
  if (refresh) {
    response.cookies.set(ACTIVITY_COOKIE, refresh, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  }
  return response;
}

export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === "/robots.txt" || req.nextUrl.pathname === "/sitemap.xml") {
    return NextResponse.next();
  }
  const clientIp = getClientIp(req.headers);
  if (!allowRequest(`request:${clientIp}`, 120, 60 * 1000)) {
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } },
      { status: 429 },
    );
  }

  const { pathname } = req.nextUrl;
  const { locale, rest } = splitLocale(pathname);
  const effectiveLocale = locale ?? routing.defaultLocale;
  // RSC navigations add a `_rsc` cache-buster; it is not part of the page address.
  const query = new URLSearchParams(req.nextUrl.search);
  query.delete("_rsc");
  const search = query.toString();
  const destination = `/${effectiveLocale}${rest}${search ? `?${search}` : ""}`;
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const idle = idlePolicy(req, token);
  if (idle.expired) {
    // Sign-in and auth endpoints stay reachable (with the stale session cleared); everything else is refused.
    if (rest === "/login" || pathname.startsWith("/api/auth/")) {
      return clearSession(pathname.startsWith("/api/") ? NextResponse.next() : routeWithCsp(req, destination));
    }
    if (pathname.startsWith("/api/")) {
      return clearSession(NextResponse.json({ error: { code: "SESSION_IDLE", message: "You were signed out after a period of inactivity. Sign in again." } }, { status: 401 }));
    }
    return clearSession(NextResponse.redirect(new URL(authPagePath(effectiveLocale, "login", destination), req.nextUrl)));
  }

  if (pathname.startsWith("/api/")) {
    return withActivity(NextResponse.next(), idle.refresh);
  }

  if (rest === "/change-password") {
    if (!token) {
      return NextResponse.redirect(new URL(authPagePath(effectiveLocale, "login", req.nextUrl.searchParams.get("callbackUrl")), req.nextUrl));
    }
  } else {
    // The login page checks the database. A revoked cookie must still reach it.
    if (rest !== "/login" && token?.mustChangePassword) {
      return NextResponse.redirect(new URL(authPagePath(effectiveLocale, "change-password", destination), req.nextUrl));
    }
    const allowedRoles = rolesForRoute(rest);
    if (allowedRoles) {
      if (!token) {
        return NextResponse.redirect(new URL(authPagePath(effectiveLocale, "login", destination), req.nextUrl));
      }
      if (!allowedRoles.includes(String(token.role))) {
        const ownDashboard = `/${String(token.role ?? "STUDENT").toLowerCase()}`;
        return NextResponse.redirect(localizedUrl(ownDashboard, effectiveLocale, req.nextUrl));
      }
    }
  }

  return withActivity(routeWithCsp(req, destination), idle.refresh);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
