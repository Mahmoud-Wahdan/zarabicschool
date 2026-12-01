import { randomUUID } from "node:crypto";
import {
  clearFailures,
  getFailureStatus,
  recordFailure,
} from "../rate-limit";
import { logEvent } from "../observability/logger";
import { normalizeUsername } from "../validation/auth";

/**
 * Login lockout (D90, owner 2026-10-30): 3 wrong passwords block that sign-in for
 * 15 minutes. Keyed so that an attacker cannot lock the real user out from elsewhere:
 * - (username, address): 3 failures in 15 min → blocked 15 min (the owner's rule);
 * - address: 20 failures in 10 min (spraying many usernames) → blocked 10 min;
 * - username from every address: 50 failures in 1 h (a distributed attack) → blocked 15 min.
 * Only failed attempts count; a success clears its (username, address) counter.
 * In memory (single app instance), like the other rate limits: a restart of the web
 * app clears every counter and block. Acceptable for staging only (owner, 2026-10-30);
 * production needs a shared store (Known risks, PROGRESS.md).
 * The address is the trusted-proxy entry of X-Forwarded-For (getClientIp), so behind
 * ngrok each tester has their own bucket and a forged left entry changes nothing.
 */
const MINUTE = 60 * 1000;
const PAIR = { limit: 3, windowMs: 15 * MINUTE, blockMs: 15 * MINUTE };
const ADDRESS = { limit: 20, windowMs: 10 * MINUTE, blockMs: 10 * MINUTE };
const USERNAME = { limit: 50, windowMs: 60 * MINUTE, blockMs: 15 * MINUTE };

const keys = (username: string, ip: string) => {
  const user = normalizeUsername(username);
  return { pair: `login:pair:${user}:${ip}`, address: `login:ip:${ip}`, username: `login:user:${user}` };
};

export function loginBlocked(username: string, ip: string) {
  return getLoginBlockStatus(username, ip) !== null;
}

export function getLoginBlockStatus(username: string, ip: string) {
  const key = keys(username, ip);
  const buckets = [
    {
      key: key.pair,
      bucket: "username_ip" as const,
      reason: "USERNAME_AND_IP_FAILURE_THRESHOLD" as const,
    },
    {
      key: key.address,
      bucket: "ip" as const,
      reason: "IP_FAILURE_THRESHOLD" as const,
    },
    {
      key: key.username,
      bucket: "username" as const,
      reason: "USERNAME_FAILURE_THRESHOLD" as const,
    },
  ].flatMap(({ key: bucketKey, bucket, reason }) => {
    const status = getFailureStatus(bucketKey);
    return status
      ? [{
          bucket,
          reason,
          failedAttempts: status.failedAttempts,
          remainingLockoutMs: status.remainingMs,
        }]
      : [];
  });

  return buckets.length > 0
    ? { blocked: true as const, buckets }
    : null;
}

export function logLoginBlock(
  event: "[AUTH] LOGIN_BLOCKED" | "[AUTH] USER_BLOCKED",
  requestId = randomUUID(),
) {
  logEvent({
    level: "WARN",
    event: event === "[AUTH] LOGIN_BLOCKED" ? "auth.login.blocked" : "auth.user.blocked",
    requestId,
    errorCategory: "authentication",
    authFailureCategory: "rate_limited",
  });
}

export function recordLoginFailure(username: string, ip: string) {
  const key = keys(username, ip);
  recordFailure(key.pair, PAIR.limit, PAIR.windowMs, PAIR.blockMs);
  recordFailure(key.address, ADDRESS.limit, ADDRESS.windowMs, ADDRESS.blockMs);
  recordFailure(key.username, USERNAME.limit, USERNAME.windowMs, USERNAME.blockMs);
}

export function recordLoginSuccess(username: string, ip: string) {
  clearFailures(keys(username, ip).pair);
}
