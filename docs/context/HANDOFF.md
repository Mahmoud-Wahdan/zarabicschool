# Handoff

## Current release direction - group scheduling visibility (2026-12-08)

The owner replaced destructive group removal with an academy-scoped UI setting managed by Admin under Accounts. `docs/batch5-group-scheduling.patch` restores the previous group schema and logic, retains B5-01, excludes both group-removal migrations and adds the toggle. Apply the patch from the repository root, then regenerate Prisma Client and verify the resulting app before using the release. See [DECISIONS.md](DECISIONS.md#group-sessions-as-an-academy-ui-setting-owner-2026-12-08). The Claude implementation status below describes the mixed working copy before this release split.

## Batch 5 — current status (2026-12-08, after the Consolidated Continuation Directive)

- **Branch / Git:** `remove_overTime_addsomeFetueres` @ `647d214`. Everything below is uncommitted. Owner commits, pushes, applies migrations and deploys.
- **Authority:** `DECISIONS.md` → "Batch 5 owner decisions" (Q1–Q20) and "Group sessions removed completely (final 2026-12-08)", which supersedes the earlier "historical group records preserved" rule and the group-series question. Rules: `BUSINESS_RULES.md` → "Batch 5 rules". Spec §0 (R70 revised), plan "Group sessions removed completely", ledger `.superpowers/sdd/2026-12-08-batch-5/progress.md`, runbook `docs/specs/group-session-removal-runbook.md`.
- **Implemented and locally verified (focused tests, tsc, ESLint):**
  - Session history (B5-01) with the §4 corrections: fail-closed writes in the caller's transaction (no "not applied" skip), key allowlist with scalar values, explicit Supervisor serializer (no `financial`, no teacher-pay events, no settlement reason), `CREATED` on every creation path, `MARKED_MISSED` on request approval, locked re-read before an update (409 `SESSION_CHANGED`).
  - Group sessions removed from the application: no session type anywhere; Enrollments page/API, roster removal, `ROSTER_REMOVED` and the per-student request scope removed; a replacement must be for the session's own student; group labels/filters gone; public copy says one-to-one (About/Terms wording changed — owner may want legal review).
- **Migrations prepared, applied only to a disposable local database (28/28 checks), in this order:** `20261208090000_remove_group_sessions` (destructive; stops on money/audit links or a private session with two students; nothing changes when it stops), `20261208100000_session_events`, `20261208110000_private_sessions_only`. **Not applied** to shared, staging or production; group sessions are **not** deleted anywhere real. Release order: stop worker → `prisma migrate deploy` → deploy app → post-checks (runbook §3, §6). New code needs migration 2 before reschedule/cancel work (fail-closed).
- **Open owner decisions:** G1 schema shape (keep one-row `session_students` junction — recommended — or move `student_id` onto `sessions`); G2 reconciliation only if the inventory finds group sessions tied to money (recommended: detach links, keep amounts; needs approval of a one-off append-only bypass). Run runbook §1 inventory (read-only) to know whether G2 applies.
- **Known limitations:** E2E fixtures `free-trial.spec.ts` and `notification-links.spec.ts` insert sessions in autocommit and will be refused after migration 3 (E2E deferred). Several edited tests are git-ignored (`tests/*` allow-list). 19 pre-existing cosmetic schema-name drifts (not Batch 5) left alone.
- **Graphify:** `webapp/graphify-out/` (local, untracked). It predates the removal; refresh before relying on it for B5-26.
- **Next action:** Phase 3 — B5-02 one-calendar-month reschedule window anchored to each session's own original start and timezone (no academy-wide timezone setting), then B5-03 attendance, B5-04 makeup settlement (independent review + disposable DB).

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
