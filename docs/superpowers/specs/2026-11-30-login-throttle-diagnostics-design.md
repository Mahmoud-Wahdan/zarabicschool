# Login Throttle Diagnostics — Design

## Intent

Make the generic `[AUTH] LOGIN_BLOCKED` response diagnosable without exposing credentials, cookies, raw addresses, or complete login identifiers, and without changing rate-limit behavior.

## Current rules

| Bucket | Key | Window and threshold | Lockout |
|---|---|---|---|
| username + address | `login:pair:<trimmed-lowercase-input>:<client-ip>` | 3 failures in 15 minutes | 15 minutes |
| address | `login:ip:<client-ip>` | 20 failures in 10 minutes | 10 minutes |
| username | `login:user:<trimmed-lowercase-input>` | 50 failures in 60 minutes | 15 minutes |

`normalizeUsername` trims and lowercases the submitted identifier. Pair/IP/username keys are derived from that normalized value and `getClientIp`; no user agent is used. Failed authentication attempts for missing/inactive users and password mismatches increment all three buckets. A success clears only the matching pair bucket. Each counter and lockout is held in an in-process `Map`; it is lost on process restart and is not shared across Vercel function instances.

The window starts with the first failed attempt. A block starts when the bucket's count reaches its limit, for the configured block duration measured from that threshold-reaching failure. Requests already blocked are rejected before another failure is recorded, so denied requests do not extend the lockout. Expired buckets no longer block; a new failure after the window begins a fresh counter. `resetRateLimits` clears all in-memory state (test helper); successful auth clears only the pair key.

## Approaches

1. **Chosen — query current bucket state and log static diagnostics.** Add a read-only failure-status accessor, return every active bucket with fixed bucket/reason labels, count and remaining milliseconds, and include a server-generated UUID request ID. This is minimal, preserves thresholds and keys, and handles simultaneous blocks without exposing identity values.
2. **Change the bucket policy or move to shared storage now.** This may address a production architecture limitation but cannot identify which current scope blocked this teacher, changes operational/security behavior, and exceeds this diagnostic request.
3. **Log the attempted username or IP for manual correlation.** Rejected because it exposes personal identifiers and is unnecessary for distinguishing the three bucket scopes.

## Requirements and constraints

- Preserve all existing limits, key generation, expiry, clearing, and generic 401 behavior.
- Log only fixed bucket labels/reason codes, failed-attempt counts, remaining lockout milliseconds, and a generated correlation ID.
- Never log passwords, tokens, cookies, raw IP addresses, complete usernames, emails, phones, or request bodies.
- Include all active buckets when more than one blocks the request. Log each with its fixed bucket label, reason code, `failedAttempts`, and `remainingLockoutMs`.
- Apply diagnostics to both early `LOGIN_BLOCKED` and canonical-account `USER_BLOCKED` rejection paths.
- Generate one UUID request correlation ID for each emitted diagnostic. The logger accepts only the event label and sanitized status, never the submitted identity or IP.
- Do not resume Free Trial. No production DB/log access, deployment, or push.

## IP-sharing finding

`getClientIp` reads the `X-Forwarded-For` chain from the right using `TRUSTED_PROXY_HOPS` (integer 1–5, default 1), then falls back to `x-real-ip`, then the literal `"unknown"`. If the chain has at least the configured number of entries, it selects `chain.length - hops`; otherwise it selects the rightmost available entry. Vercel documents `x-forwarded-for` as the client's public IP and `x-vercel-forwarded-for` as equivalent; `getClientIp` does not read the latter directly. Different devices/users may therefore share the address bucket when they use a shared public egress (carrier NAT, workplace/school Wi-Fi), or if both supported address headers (`x-forwarded-for`, `x-real-ip`) are absent and both map to `"unknown"`. The username bucket intentionally spans addresses for the same normalized identifier. In the first auth check that key is built from submitted input; after account lookup the `USER_BLOCKED` check uses the canonical username. Runtime-local maps also mean Vercel instances do not share counters. Deployment-specific headers and the triggering bucket are unavailable here, so no particular cause is claimed.

## Verification

Add focused tests for the three bucket thresholds and statuses, normalized key matching, cross-user shared-IP blocking, simultaneous active buckets, expiry/reset behavior, fixed diagnostic labels, UUID correlation, and absence of personal identifiers in emitted logs. Run focused Jest, TypeScript, targeted ESLint, and `git diff --check`; do not exercise production services.
