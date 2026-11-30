# Login Throttle Diagnostics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Identify which existing login lockout bucket rejected an attempt using privacy-safe diagnostics, without changing authentication or throttling policy.

**Architecture:** Expose read-only status from the existing in-memory failure buckets and build a sanitized throttle result from the existing keys. Log all currently active bucket statuses and one server-generated request UUID at both auth rejection sites.

**Tech Stack:** Next.js 16, TypeScript, NextAuth 4, Jest.

**Spec:** `docs/superpowers/specs/2026-11-30-login-throttle-diagnostics-design.md`

## Global Constraints

- Preserve 3 failures / 15 minutes / 15-minute pair lockout.
- Preserve 20 failures / 10 minutes / 10-minute address lockout.
- Preserve 50 failures / 60 minutes / 15-minute username lockout.
- Do not log passwords, tokens, cookies, raw IPs, complete usernames, emails, phones, or bodies.
- Preserve Remember Me and existing session behavior.
- No production access, push, deployment, or Free Trial work.

## Review Focus

- Simultaneously active limits must report every blocking bucket, not just the first.
- Username keys are trimmed/lowercased; case or whitespace variants must resolve to the same diagnostic status.
- Different users at one shared IP must share only the address status, not each other's pair status.
- Unknown IP fallback (`"unknown"`) means address diagnostics can reflect all requests missing both supported address headers.
- Lockout remaining time must reach zero at expiry, without changing the existing counters.

---

### Task 1: Privacy-safe lockout diagnostics

**Files:**
- Modify: `webapp/lib/rate-limit.ts`
- Modify: `webapp/lib/auth/login-throttle.ts`
- Modify: `webapp/lib/auth.ts`
- Modify: `webapp/.gitignore`
- Test: `webapp/tests/login-throttle.test.ts`

**Interfaces:**
- `getFailureStatus(key: string): { failedAttempts: number; remainingMs: number } | null`
- `getLoginBlockStatus(username: string, ip: string): { blocked: true; buckets: Array<{ bucket: "username_ip" | "ip" | "username"; reason: "USERNAME_AND_IP_FAILURE_THRESHOLD" | "IP_FAILURE_THRESHOLD" | "USERNAME_FAILURE_THRESHOLD"; failedAttempts: number; remainingLockoutMs: number }> } | null`
- `logLoginBlock(event: "[AUTH] LOGIN_BLOCKED" | "[AUTH] USER_BLOCKED", status): void` generates and logs a UUID `requestId`; accepts no username or address.

- [x] **Step 1: Write focused failing tests** for the pair threshold and expiry, address threshold shared across usernames, username threshold across IPs, normalized username lookup, simultaneous active buckets, `null` before any active lockout, and safe UUID logging.
- [x] **Step 2: Run the new Jest file** with localhost-only test guard variables and confirm it failed because diagnostics were not implemented.
- [x] **Step 3: Implement the read-only status accessor and static per-bucket diagnostic result.** Keep bucket keys private; compute remaining time from `blockedUntil - Date.now()` and filter expired/non-blocked statuses.
- [x] **Step 4: Add one generated UUID and sanitized structured diagnostics** to both `LOGIN_BLOCKED` and `USER_BLOCKED`. Do not change their order, response, threshold behavior, or recorded failures.
- [x] **Step 5: Unignore only the new test file and run the focused suite.**
- [x] **Step 6: Run `npm run typecheck`, targeted ESLint, and `git diff --check`.**
- [x] **Step 7: Update Shared Context and SDD evidence** with exact bucket/IP sharing behavior, test results, and remaining deployment approval; do not deploy.
