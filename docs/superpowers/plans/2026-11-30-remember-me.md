# Remember Me Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an optional Remember Me login choice with a longer, role-restricted session whose encrypted JWT and HttpOnly cookie expire together.

**Architecture:** Keep NextAuth v4 credentials and encrypted JWT sessions. The default 8-hour policy remains; checked Remember Me selects 30 days only for non-privileged accounts that do not require a password change. A response wrapper aligns the session cookie expiry with the encrypted JWT's actual `exp`, while `getAuthSession()` retains its database-backed activation and `sessionVersion` validation.

**Tech Stack:** Next.js 16 App Router, NextAuth 4, TypeScript, React, next-intl, Jest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-30-remember-me-design.md`

## Global Constraints

- Do not use another worktree; work in `G:\programming\zarabicschool`.
- Normal session policy remains 8 hours; remembered policy is 30 days for eligible non-privileged users.
- Admin/Supervisor and `mustChangePassword` sessions remain 8 hours.
- The checkbox is unchecked by default and labels are exactly `Remember me` and `تذكرني`.
- Do not expose expiry information in the login UI; do not store credentials/tokens in localStorage.
- Preserve `sessionVersion`, deactivation, password-change revocation, logout and current layout.
- Do not access production data, push remotely, deploy, resume Free Trial, or investigate LOGIN_BLOCKED until this feature is implemented and verified.

## Review Focus

1. A forged/modified checkbox or credential must not extend Admin/Supervisor sessions; test privileged roles with `rememberMe=true`.
2. A session requiring password change must not receive the longer policy; test this condition even when selected.
3. Missing role/legacy token claims must fail to the existing short policy; test missing policy claims.
4. Cookies emitted by login and `/api/auth/session` must not outlive the encoded JWT, and sign-out clearing cookies must remain clearing; test issuance, refresh and deletion.
5. Session revocation remains effective after login; retain/run current tests for stale `sessionVersion`, deactivation increments and password-change increments.

## Task 1: Define and test the session-duration policy

**Files:**
- Create: `webapp/lib/auth/session-policy.ts`
- Create: `webapp/tests/session-policy.test.ts`

**Interface:**
- Produces `getSessionMaxAge(role: string | undefined, rememberMe: boolean, mustChangePassword: boolean): number`.
- Constants: normal `8 * 60 * 60`; remembered `30 * 24 * 60 * 60`.
- Only TEACHER, STUDENT and GUARDIAN can use the remembered age. Missing/unknown role, ADMIN, SUPERVISOR, unchecked state or forced password change returns normal age.

- [x] Write tests for default, opted-in eligible roles, privileged roles, forced password change and missing role.
- [x] Run `npm test -- --runInBand tests/session-policy.test.ts`; expected missing-module failure observed.
- [x] Implement the minimal policy helper and rerun the focused test: **9/9 passed**.

## Task 2: Add the login checkbox and localization

**Files:**
- Modify: `webapp/app/[locale]/login/login-form.tsx`
- Modify: `webapp/messages/en.json`, `webapp/messages/ar.json`
- Create: `webapp/tests/login-form.test.tsx`

**Interface:**
- Native checkbox `name="rememberMe"`, unchecked by default, associated visible label from `login.rememberMe`.
- Forward `rememberMe: "true" | "false"` to `signIn("credentials", ...)`; do not include it in loginSchema username/password validation.
- Use a compact, keyboard-operable control with existing theme/RTL tokens; show no duration or expiry text.

- [x] Add rendered tests that assert unchecked default and the exact localized label; assert checked state forwards `"true"` and default state forwards `"false"`.
- [x] Run the focused component test and confirm it fails for missing checkbox/forwarding.
- [x] Implement the checkbox and two locale strings without changing surrounding login layout.
- [x] Rerun the component test and targeted ESLint: **4/4 passed**; Impeccable detector clean.

## Task 3: Enforce consistent role-aware JWT and cookie expiry

**Files:**
- Modify: `webapp/lib/auth.ts`
- Create: `webapp/lib/auth/session-cookie-expiry.ts`
- Modify: `webapp/app/api/auth/[...nextauth]/route.ts`
- Create: `webapp/tests/session-cookie-expiry.test.ts`
- Modify: `webapp/tests/session-policy.test.ts` if needed for encoder coverage.

**Interface:**
- JWT claim `rememberMe?: boolean` and `authSessionExpiresAt?: number`; do not expose Remember Me or token contents through the Session object.
- Credentials provider accepts only the literal `"true"` as opted-in.
- `jwt.encode` calls NextAuth's `encode` with policy age from the authenticated token. The JWT callback sets/refreshes the policy deadline; `session.expires` is derived from it.
- `synchronizeSessionCookieExpiry(response, secret)` returns a response whose session-token cookie `Expires` matches the encrypted JWT `exp`; leave logout-clearing cookies untouched. Preserve all response headers/body and cookie security attributes.

- [ ] Add tests proving session-cookie expiry matches decoded JWT `exp`, and session clearing retains `Max-Age=0`; observe them fail before implementation.
- [ ] Implement the callback/encoder policy and response wrapper using NextAuth 4 APIs; do not weaken DAL checks.
- [x] Run focused auth policy, cookie and `auth-session-version` tests with localhost-only Jest guard variables (4 suites, 22 tests passed).
- [x] Run changed-file ESLint, `npm run typecheck`, `git diff --check`, full Jest (14 suites, 80 tests), and `npm run build`; all passed. A direct isolated Playwright browser check passed for English/Arabic labels, unchecked state, LTR/RTL, mobile overflow and desktop rendering with dark color-scheme preference. The full configured suite remains blocked by missing global setup/teardown, remote `.env` loading and `sh` server commands.
- [x] Run the Impeccable detector on the login form; the recorded result was `[]`.
- [x] Update `docs/context/CURRENT_STATE.md`, `docs/context/HANDOFF.md`, and `docs/specs/PROGRESS.md` with actual outcomes; keep LOGIN_BLOCKED and Free Trial clearly pending/paused.

## Acceptance

- Default login behavior remains the existing 8-hour policy.
- Selecting Remember Me gives a non-privileged, password-ready account 30-day session persistence.
- Admin, Supervisor, forced-password-change and missing/unknown-role sessions remain 8 hours.
- JWT `exp`, cookie `Expires`, and Session `expires` agree; sessionVersion and existing revocation behavior remain enforced.
- UI strings, default checkbox state, RTL/LTR and existing themes are intact.
- Checks report actual results; no production DB, push or deployment.
