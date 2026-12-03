# Handoff

## Notification links and sign-in continuation (2026-12-03)

Local edits connect outbound WhatsApp messages to role-specific platform destinations and preserve a validated return path through sign-in and mandatory password change. Credential messages now include a login link. Shared inbox routing moved to `webapp/lib/notifications/job-href.ts`. The previously ignored family-card regression test now has a Git inclusion rule. These edits are pending typecheck, focused tests and a destination audit, including expired sessions, daily schedules, report notifications and messages with existing links. Continue with those checks first. The owner deferred Playwright and set a 50% five-hour usage ceiling.

## Mobile-first Free Trial updates (2026-12-02)

Latest local verification on `0b97d2c` plus working changes: the staff panel now has localized time-conflict recovery and both staff data sources filter conversion events for Supervisor. The confirmed family schedule now displays the viewer's timezone and the card reflects rebooking and closed absence decisions. See the [phase register](../specs/phase-free-trial-experience-and-acquisition.md#mobile-rerun-and-family-card-regressions) for fresh evidence and the open mobile gate.

At documentation handoff, local HEAD and the locally stored origin tracking ref both pointed to `0b97d2cf94306e0d8b17b73969758227ba28aed7` on `remove_overTime_addsomeFetueres`. This observation does not verify the running website. Recheck the local working tree before edits and preserve owner changes.

Read the [phase register](../specs/phase-free-trial-experience-and-acquisition.md) and its linked plans. Implement locally from the existing code. First demonstrate the Guardian → Supervisor → Guardian booking journey at 390px with a successful confirmation and a genuine conflict. Follow every mobile slice with desktop regression coverage. Record evidence and outstanding checks in English. Use the December 1 inventory below as historical context.

## Previous Free Trial continuation (2026-12-01)

- Active workspace: `G:\programming\zarabicschool`, branch `remove_overTime_addsomeFetueres`, HEAD `9b7a455` (`DB`). Preserve this checkout and do not create or switch worktrees.
- Owner authorized immediate completion of the existing Free Trial implementation and confirmed the recent production database issues are resolved. This does not authorize production database access/mutation, production migrations, deployment or remote push.
- Reuse existing trial schema, booking/scheduling, settlement, conversion and report workflows. Do not rebuild working functionality.
- Remaining known gaps: enforce paid/trial-history eligibility for existing and new Student profiles; allow eligible existing Students to request without a new registration; add the Student-management Grant Free Trial action and a fully actionable Admin/Supervisor operational UI; finish/verify Student, Guardian and Teacher integration.
- Current Admin route `/[locale]/admin/trials` is a read-only list, not a complete management interface. Exact navigation paths must be verified after implementation; all required functions must be available through normal navigation.
- Preserve `TrialEvent.eventType` → `event_type`, payroll foreign keys/indexes, existing migration history, account identity-review safeguards, paid-credit isolation and the current teacher payroll settlement path.
- Use test-first changes and only local/isolated non-production testing. Fresh probe: PostgreSQL binaries, Docker and Bash are absent; `wsl --status` exits 50 with no usable distro. `playwright.config.ts` references missing setup/teardown, loads `.env`, can start real OpenWA, and uses `sh`; do not run it unchanged or use the Supabase host.
- Complete Free Trial before resuming the separate Data Integrity or broader dashboard-improvements phases. Record actual checks and blockers in the Free Trial plan and `.superpowers/sdd/2026-11-30-free-trial-implementation/progress.md`.

## Historical handoff entries (2026-11-30 and earlier; not current status/authorization)

## Active workspace and authorization

- Active workspace: `G:\programming\zarabicschool` on the existing branch `remove_overTime_addsomeFetueres`; verified HEAD at transfer: `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`.
- Owner explicitly authorized a production deployment of the Remember Me and authentication-diagnostics hotfix only; this supersedes earlier blanket no-push/no-deploy instructions. Do not create another worktree, use Codex/Antigravity, access/modify production data, deploy or modify the Railway worker, merge/delete accounts, add OTP, or restore overtime behavior. Current deployment is blocked; do not push `main` because repository deployment guidance says that also triggers Railway.
- SUP-01 transfer checkpoint: source commit `8af2bbe8b9b53a0576a8a76fa3e53aa1e1cda93e` on `feature/free-trial-workflow`; its changes and SDD evidence are now in this checkout. Source worktree is preserved and is no longer active.
- Local test execution is authorized, only against isolated non-production test infrastructure. The `.env` currently points to Supabase; do not use it for E2E.

## Current priority

- Remember Me is implemented: default sessions remain 8 hours; opted-in TEACHER/STUDENT/GUARDIAN sessions may persist for 30 days; ADMIN/SUPERVISOR and forced-password-change sessions remain 8 hours. JWT/cookie/session expiry alignment and existing `sessionVersion` behavior are preserved.
- Verification passed: focused Jest 4 suites/22 tests, full Jest 14 suites/80 tests, TypeScript, changed-file ESLint, production build and `git diff --check`.
- A direct isolated Playwright browser check passed for English/Arabic labels, unchecked state, LTR/RTL, mobile overflow and desktop rendering under dark color-scheme preference. The full configured suite remains blocked by missing global setup/teardown, remote `.env` loading and `sh` server commands.
- Privacy-safe throttle diagnostics are implemented locally for both blocked auth paths: generated UUID request ID, static bucket/reason labels, failed-attempt count, and remaining lockout milliseconds. No complete personal identifiers or credentials are logged. Existing limits and keys are unchanged.
- Exact rules and shared-IP analysis are in `docs/context/CURRENT_STATE.md` and `docs/superpowers/specs/2026-11-30-login-throttle-diagnostics-design.md`. Shared egress/`unknown` address fallback can make unrelated users share the IP bucket; same normalized identifier shares username scope across addresses; Vercel instances do not share in-memory state.
- The teacher's specific cause remains unconfirmed because no production logs, headers, or deployed environment were accessed. The owner has approved deployment, but release preflight found the active branch is not production `main`, its auth code depends on `sessionVersion` absent from the production schema, and no Vercel-only deployment path is configured locally. No commit, push, or deployment was made. Do not change limits before evidence. Free Trial stays paused.
- Free Trial and Data Integrity remain paused until instructed.

## Next implementation phases

1. Approved Free Trial rules and local test authorization are recorded in `BUSINESS_RULES.md` and `DECISIONS.md`; do not ask again for product-policy approval.
2. Free Trial Task 1 is blocked before implementation. Existing Student Application approval does not prevent duplicate accounts, while nullable/non-unique phone and email cannot safely establish identity. Resolve the matching and duplicate-application outcome without inferring identity or auto-merging; see `docs/context/DECISIONS.md` and `.superpowers/sdd/2026-11-30-free-trial-implementation/task-1-report.md`.
3. Keep Playwright blocked until a fail-closed, schema-compatible fixture and isolated local PostgreSQL are available. Do not use the Supabase URL in `.env`.
4. No Free Trial application/schema code has been added. The Data Integrity/Duplicate Prevention specification and preliminary plan are saved; its broad implementation remains deferred until Free Trial verification and separate authorization.

## SUP-01 status

**IMPLEMENTED — AVAILABLE CHECKS PASSED — E2E VERIFICATION PENDING.** Focused Jest passed 1/1 using a mocked database call and a dummy URL restricted to `127.0.0.1`; changed-file ESLint, `git diff --check`, Prisma generation and TypeScript check passed in the original checkout. The transferred E2E's Arabic accessible name now matches the verified locale string; targeted ESLint and TypeScript checks pass, but browser verification remains blocked. E2E config references support files deleted in commit `43d2e33`; the historical fixture is unsafe unchanged because it inherits the ambient database URL, writes to the seed academy and imports a missing helper. `.env` uses remote Supabase and must not be used. No local PostgreSQL, Docker or WSL distro is available; Playwright server commands also assume `sh`.

## Progress recording

Use the plan's task IDs and checkboxes, and update `CURRENT_STATE.md` after each phase. Keep test evidence tied to exact commands/results; never carry historical test counts forward as current evidence. Record E2E blockers as blockers, not passes.

## 2026-11-30 authentication hotfix deployment preflight

- Production branch confirmed as `main` at `43b2eb32036e6d148c51fd298df9269eea803e18`. Active branch remains `remove_overTime_addsomeFetueres` at `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; comparison after fetching `main`: 3 commits exist only on `main`, 35 only on the active branch. The current auth implementation reads `sessionVersion`, which is absent from the production branch's Prisma schema/auth baseline; it cannot safely be promoted as an isolated patch without porting and verifying against that baseline.
- Deployment docs state a push to `main` triggers both Vercel and Railway. No Vercel CLI or linked `.vercel` project is present, and no Vercel-only deployment workflow was identified. The explicit restriction against changing Railway therefore blocks the requested deployment path. No migration or environment variable was added by the hotfix.
- Fresh verification on the current checkout: `npm test -- --runInBand` passed 15 suites / 88 tests; `npm run typecheck`, targeted ESLint, `npm run build`, and `git diff --check` passed. These checks do not validate the hotfix against production `main`.
- `webapp/.gitignore` now excludes generated screenshots, Playwright traces, and test temp directories while retaining permanent test source files; `git check-ignore` confirmed the intended paths, including `.env.test.local`, are ignored.
- No auth hotfix commit, push, deployment, production login check, or health request was made. All unrelated dirty work is preserved. Next: establish an approved Vercel-only deployment route and port/revalidate auth against current `main`; then perform the authorized production verification. Free Trial and Data Integrity remain paused.

## Payroll handoff — 2026-11-30

- Active workspace remains `G:\programming\zarabicschool`, branch `remove_overTime_addsomeFetueres`, HEAD `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; no commit or new worktree. Preserve all unrelated dirty auth, SUP-01, and planning changes.
- Default teacher hourly rate implementation is present. Custom rate remains higher precedence at the session start; absent custom policy falls back to the effective academy default. Admin can omit a custom rate for teacher creation/approval. Approval and settlement remain atomic, and posted history is not recalculated.
- Code-review follow-up fixed pending earnings overcount by deduplicating group reports and excluding sessions with an existing session credit; pending teacher approval now honors the Admin-selected EGP/USD custom-rate currency. Regression tests cover these cases plus optional/invalid rates and Supervisor restriction.
- Fresh verification on 2026-11-30: focused payroll/report Jest 10 suites / 44 tests and full Jest 25 suites / 132 tests passed with a dummy localhost URL; typecheck, targeted ESLint, Prisma validation, production build, relevant Arabic/English locale parity, and `git diff --check` passed. The optional-rate creation regression was observed failing with a required schema and passing after restoration.
- Code review is resolved with no remaining material issue. The reviewer noted a possible brief stale display if another approval creates a credit after the page reads the ledger; this affects only the estimate, not the idempotent settlement. No PostgreSQL migration execution, database-backed rollback/retry or concurrency test, or Playwright verification was possible. The configured `.env` targets remote Supabase and was not used for tests; no production DB was accessed.
- Before deployment, apply `prisma/migrations/20261130171500_default_teacher_hourly_rate` in the intended environment and have an Admin enter the real amount, currency, and effective date. Do not invent a rate or recalculate approved earnings. No production migration, push, deployment, or data modification occurred.
- Keep Free Trial and Data Integrity paused. Retain PostgreSQL/Playwright checks as release blockers, and do not deploy until the migration is applied and an Admin configures the actual rate.

## 2026-12-02 implementation continuation

Resume at the first bilingual mobile Guardian-to-Supervisor booking journey. See the [continuation checkpoint](CURRENT_STATE.md#2026-12-02-continuation-checkpoint) for the local changes, database restart command and open browser checks.
