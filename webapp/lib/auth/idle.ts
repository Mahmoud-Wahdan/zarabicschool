import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Idle timeout for privileged roles (Batch 5 B5-16, owner Q13): Admin 30 minutes, Supervisor 60 minutes,
 * checked server-side in the proxy on every request. Activity is a signed, httpOnly cookie
 * (`userId.timestamp.signature`, HMAC-SHA256 with NEXTAUTH_SECRET) refreshed only by real requests; passive
 * polling (the notification badge, the device time-zone sync) never refreshes it. Without a valid marker
 * the JWT's issue time counts, so deleting the cookie never extends a session. Remember Me, the 8-hour cap,
 * revocation and sign-out-all are unchanged; other roles have no idle limit.
 */
export const ACTIVITY_COOKIE = "zs_activity";

export const IDLE_LIMIT_MS: Record<string, number> = {
  ADMIN: 30 * 60 * 1000,
  SUPERVISOR: 60 * 60 * 1000,
};

const PASSIVE_PATHS = new Set(["/api/notifications/badge", "/api/me/timezone"]);

/** Background calls that must not count as activity. */
export function isPassiveRequest(pathname: string): boolean {
  return PASSIVE_PATHS.has(pathname);
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function activityCookieValue(userId: string, at: Date, secret: string): string {
  const payload = `${userId}.${at.getTime()}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** The last-activity time in a valid marker for this user, or null. */
export function readActivity(value: string | undefined, userId: string, secret: string): number | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== userId) return null;
  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`, secret));
  const actual = Buffer.from(parts[2]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  const at = Number(parts[1]);
  return Number.isFinite(at) ? at : null;
}

/** Whether a privileged session has been idle past its role's limit. */
export function isIdleExpired(input: { role: string; issuedAtSeconds: number | undefined; lastActivity: number | null; now: number }): boolean {
  const limit = IDLE_LIMIT_MS[input.role];
  if (!limit) return false;
  const since = input.lastActivity ?? (input.issuedAtSeconds ? input.issuedAtSeconds * 1000 : 0);
  return input.now - since > limit;
}
