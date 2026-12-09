# Current State

Snapshot: 2026-12-01, active Free Trial continuation on `remove_overTime_addsomeFetueres` at `9b7a455` (`DB`). This records source and documentation state, not fresh runtime verification.

## Batch 6 state (2026-12-09)

OpenWA is replaced by WAHA GOWS in the working tree (uncommitted, on top of uncommitted Batch 5; no migration). Jest 65
suites / 428 tests, `tsc`, ESLint on touched files and `next build` pass; no real WAHA instance was exercised. Status,
commit separation and owner steps: [HANDOFF.md](HANDOFF.md) "Resume point (2026-12-09 — Batch 6…)" and the
[cutover runbook](../specs/batch-6-waha-cutover.md).

## Batch 5 final state (2026-12-09)

All Batch 5 tasks B5-01 … B5-35 are implemented in the working tree (uncommitted). Nine migrations are pending on the shared database (verified with `prisma migrate status`): the seven Batch 5 feature migrations plus `20261209100000_tenant_isolation_triggers` and `20261209110000_batch5_query_indexes`. Verification evidence, deployment and rollback steps: [HANDOFF.md](HANDOFF.md) "Resume point (2026-12-09 — Batch 5 closed)".

## Active Free Trial continuation (2026-12-01)

- The owner authorized completing the existing Free Trial implementation in the original checkout and confirmed the recent production database issues are resolved. No production database access, production migration, deployment or remote push is authorized by that statement.
- Existing core trial schema, request/scheduling, report settlement, confirmed-payment conversion and basic role surfaces are reused. Do not rebuild them.
- Verified gaps from the current source inventory: the automatic-grant helper does not enforce the newly approved history-based eligibility predicate and is only called during new Student provisioning; an existing eligible Student with no entitlement cannot use the current entitlement-required request path. The Admin `/[locale]/admin/trials` page is a read-only list and lacks operational controls, including the required Grant Free Trial action in Student management.
- Admin/Supervisor APIs and a disposition handler already exist; they must be extended only where actions are absent. Supervisor must remain finance-free. Existing request form, report/session and notification/payroll seams must be reused.
- The current 2026-12-01 continuation has changed policy/context/planning documents only; no source or test files have been modified yet. Fresh baseline `npm test -- --runInBand` passed 35 suites / 173 tests with explicit `DATABASE_URL=postgresql://test:test@127.0.0.1:65432/test` and `TEST_ALLOWED_DB_HOST=127.0.0.1`; port 65432 was confirmed closed, so no database connection occurred. Project Jest setup logged dotenv `injected env (0)` diagnostics; no production URL was used.
- Fresh `npx prisma validate` and `npm run db:generate` passed with `DATABASE_URL` explicitly set to the closed localhost test port. Both used the existing schema only; no migration or database connection was made.
- Historical SDD verification claims (including prior full-Jest/build results) are not fresh evidence. Re-run relevant checks before reporting. Fresh infrastructure probe: `psql`, `postgres`, `pg_ctl`, Docker and Bash are unavailable; `wsl --status` exits 50 and no usable distro is installed. `playwright.config.ts` loads `.env`, references missing global setup/teardown, may start real OpenWA, and relies on `sh`; do not execute it unchanged. No production/Supabase URL was accessed.
- Loaded/used skills for the active effort: Using Superpowers, Brainstorming, Writing Plans, Executing Plans, Test-Driven Development, Subagent-Driven Development, Systematic Debugging, Requesting Code Review, Receiving Code Review, Verification Before Completion, and Impeccable. Installed specialist skill attempts for Frontend Design/UI/UX, Next.js, React Best Practices, Prisma, PostgreSQL, Accessibility, Playwright and Application Security were unavailable; the current Next.js/Impeccable project guides were read instead.

### Focused Free Trial implementation inventory

| Area | Current classification | Evidence / remaining work |
|---|---|---|
| Prisma trial models and migration | Complete and reused | Entitlement, booking request, session association, event/audit and conversion records exist. Preserve the applied migration and all mapping/constraint corrections. |
| Automatic entitlement | Partial | Grant helper and new-profile provisioning exist; automatic eligibility/history checks and existing-profile handling are missing. |
| Eligibility | Partial / backend gap | Existing entitlement-required request path excludes otherwise eligible legacy Students. Implement paid/trial history rules; a zero credit balance alone is not eligibility. |
| Student/Guardian booking | Partial | Role-scoped request route and request form exist; an available entitlement is required. Add existing eligible Student path and verify per-child relationship enforcement and duplicate submissions. |
| Staff scheduling/disposition | Backend present; UI partial | Session scheduling and Admin-only disposition APIs exist. Direct scheduling and full operational controls are not exposed by the read-only staff page. |
| Admin API/UI | API partial; UI read-only | Trial list and disposition routes exist. Admin needs search/history, Student-management Grant Free Trial, direct scheduling and lifecycle/report follow-up controls. |
| Supervisor API/UI | API partial; operational UI incomplete | Shared staff listing/disposition APIs exist. Complete approved operations and verify every response excludes financial data; exceptional grants stay Admin-only. |
| Student dashboard | Partial | Basic request surface exists; discoverable eligibility, full lifecycle, session details, teacher/duration, secure Zoom join and follow-up need completion/verification. |
| Guardian dashboard | Partial | Basic family request integration exists; expose separate child eligibility/status and verify linked-child isolation. |
| Teacher experience | Partial / needs verification | Reuse existing session and per-student report flow; verify trial identification, secure join, report submission and revision status in My Day. |
| Payroll and paid-credit isolation | Core backend integrated; fresh regression pending | Existing settlement path handles approved trial reports and avoids paid-credit deduction while retaining teacher compensation. Re-run tests; do not change payroll architecture or historical earnings. |
| WhatsApp notifications | Existing infrastructure; trial coverage needs verification | Reuse queued worker/templates and logical-event deduplication. Never claim queued messages were delivered. |
| Conversion | Backend present; UI/follow-up partial | Conversion is connected to authoritative paid settlement; verify replay/idempotency and show confirmed conversion only after payment. |
| Public identity protection | Partial; safeguards remain | Public Applications are separate from persisted Student eligibility. Do not match by contact fields, auto-link, merge, delete, or duplicate accounts; unresolved conflicts require authorized review. |
| End-to-end UI/locale verification | Not yet verified | Verify normal navigation, Arabic RTL/English LTR, responsive states, accessibility and full role journeys; browser/database infrastructure must be isolated and fail-closed. |

## Git baseline

- Repository: `Mahmoud-Wahdan/zarabicschool`
- Branch: `remove_overTime_addsomeFetueres`
- HEAD: `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d` (`remove the overtime and apply some changes at supervisor-zoom-alert`)
- Branch tracked `origin/remove_overTime_addsomeFetueres`; the initial status showed no ahead/behind marker.
- No staged or tracked working-tree changes were present at takeover. Two pre-existing untracked files were present and must be preserved: `docs/remove-session-overtime.patch` and `docs/supervisor-zoom-alerts.patch`.

The patch files were checked read-only with `git apply --reverse --check`; both checks succeeded, confirming their changes are present in the current worktree. They were not applied or edited.

## Recovered work

1. Commit `15aa9db6530eda98b7d8a9a1e3b4447f70f3159f` updated `docs/CONTEXT.md` and added `docs/specs/deferred-dashboard-improvements.md` on 2026-11-29. The dashboard document is a deferred scope record, not an implementation plan. Its proposed order starts with Supervisor operations, then Admin follow-up, then Teacher and family surfaces.
2. Commit `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d` removed the Admin overtime queue/page and report overtime endpoint/UI/strings, and added Supervisor upcoming missing-Zoom-link alerts plus a direct Admin session-management link.
3. The second commit also changed session filtering and anchors in the Admin sessions page. Its corresponding patch is present and reverse-checks successfully.
4. The current branch contains these changes. They are committed; the two patch files remain separate, untracked artifacts.
5. The branch's code changes were not runtime-tested in this takeover. No matching focused tests for overtime removal or the new Zoom alert were found in `webapp/tests/` or `webapp/e2e/`.

Git records the two commits under the repository owner's identity; it does not establish which tool authored them.

## Other persisted workspace

The registered Antigravity worktree `C:\Users\lens\.gemini\antigravity\worktrees\zarabicschool\continue_session_phase_five` is clean at `d9f79bf7674b075d0c7cad1b0f1072c0547b7359` (`continue_session_phase_five`). That commit is an ancestor of the current branch, which has 287 additional commits. Its `docs/HANDOFF.MD` is an older October handoff, not a newer source of current implementation state.

## Pre-transfer implementation evidence (historical; superseded by the active continuation above)

- No trial implementation was found in the application schema, routes, messages or relevant source search. The existing `Session`, `SessionStudent`, `SessionReservation`, `Report`, attendance and ledger flows are candidate building blocks; trial policy and financial treatment remain open.
- Overtime claim UI and the claim/approval route were removed by the current commit. Legacy `Report` overtime columns and historical `OVERTIME` adjustment categorization remain in the schema/domain helpers; do not delete or rewrite historical data. Confirm no active write path remains in the authorized verification task.
- The Supervisor dashboard currently shows upcoming missing/invalid Zoom links, late-report and monthly-report alerts, and a pending `SessionRequest` count. However, the deferred plan asks for pending rescheduling requests: `SessionChangeRequest` is a distinct model/API from `SessionRequest`, and the Supervisor page does not currently count that queue. This is the verified Supervisor dashboard gap; see `SUP-01`.
- Admin, Teacher, Student and Guardian dashboards already include portions of their deferred scope (e.g. unpaid invoices, next class, report actions, student homework, per-child schedule/credit summary). The implementation plan requires a gap check before adding or redesigning any of these.
- The Admin dashboard currently labels invoices as unpaid/PENDING and renewals as PAST_DUE. `Invoice` has no due-date rule in the current helper, so the dashboard must not call invoices "overdue" without an owner decision.
- Dashboard implementation paths exist for all roles; see `FILE_MAP.md`. The project has Jest and Playwright tooling, but the currently tracked `webapp/tests/` inventory is small relative to the historical `PROGRESS.md` test counts.

## Post-documentation working tree

- Branch and HEAD remain `remove_overTime_addsomeFetueres` at `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; no commit was created.
- Tracked documentation changes: root and `webapp/` `AGENTS.md`, `docs/CONTEXT.md`, and `docs/specs/PROGRESS.md`.
- New documentation: `.github/copilot-instructions.md`, the eight files under `docs/context/`, and `docs/superpowers/plans/2026-11-30-zarabicschool-project-takeover.md`.
- The original `docs/remove-session-overtime.patch` and `docs/supervisor-zoom-alerts.patch` remain untracked and untouched. No application source or test files were changed.

## Verification and side effects

- No application code was changed, no tests were run or written, no database was accessed or modified, no migration was applied, and no production deployment or remote push occurred in this stage.
- `docs/INSTRUCTIONS.md` says the owner must explicitly authorize the test loop. This stage is documentation and planning only; tests are specified in the plan but not run.
- Documentation-only verification passed: `git diff --check`, reverse checks for both original patches, local Markdown-link validation and trailing-whitespace scan. No application tests, lint, typecheck or build were run.

## Previous implementation state (superseded by transfer update below)

- The original checkout above remains on `remove_overTime_addsomeFetueres` at `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; its existing takeover documentation and two original patch files remain separate and preserved.
- Authorized implementation work is isolated at `G:\programming\zarabicschool\.worktrees\free-trial-workflow`, branch `feature/free-trial-workflow`, based on that same commit.
- SUP-01 implementation is present in the feature worktree: a count-only `SessionChangeRequest` query scoped to the authorized user's academy and `PENDING`, plus a distinct localized Supervisor action linking to `/admin/sessions`. It leaves the separate `SessionRequest` action and the existing Zoom/report actions unchanged.
- Verification in the feature worktree: focused Jest 1/1 passed with a dummy `DATABASE_URL` restricted to `127.0.0.1:65432` (no database connection), `npm run typecheck` passed, changed-file ESLint passed, both locale JSON files parsed, and `git diff --check` passed. The generated Prisma client and dependency junction used for verification are ignored/local-only artifacts.
- **Still blocked:** the focused Playwright spec could not load because the committed Playwright config references missing `webapp/e2e/support/global-setup.ts`; no local PostgreSQL service is available for a safely isolated seeded dashboard fixture. Browser-level authorization, link navigation, RTL/LTR and mobile assertions are not verified.
- The independent Task 2 review found no concrete defects. SUP-01 is implemented but not fully browser-verified. The owner has authorized Free Trial implementation to proceed while the isolated browser-test blocker is resolved. No migration, production data access, commit, deployment, or remote push occurred.

## Transfer update (2026-11-30)

- Active workspace: `G:\programming\zarabicschool`, branch `remove_overTime_addsomeFetueres`, HEAD `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d` at transfer. The owner directed that implementation continue in this original checkout; no additional worktree will be created.
- Source worktree was checkpointed locally at `8af2bbe8b9b53a0576a8a76fa3e53aa1e1cda93e` (`feature/free-trial-workflow`). Relevant SUP-01 code, tests, localization, plans, specs and `.superpowers/sdd` reports/ledger were transferred. Source worktree is preserved, not active. Original patch files and prior uncommitted shared-context edits remain preserved.
- SUP-01 status: **IMPLEMENTED — AVAILABLE CHECKS PASSED — E2E VERIFICATION PENDING.** The count helper returns only the `PENDING` SessionChangeRequest count scoped by the authorized user's academy. Supervisor gets a separate localized action linking to `/admin/sessions`; the existing SessionRequest, Zoom and report actions remain distinct and unchanged.
- Post-transfer verification from `webapp/`: focused Jest passed 1/1 using a dummy `DATABASE_URL` restricted to `127.0.0.1:65432`; no DB service was listening and the mocked test made no connection. Changed-file ESLint passed. `git diff --check` and locale JSON/key validation passed.
- Typecheck was initially blocked by stale `.next/dev/types` references to the removed overtime routes and an outdated generated Prisma Client. This was resolved safely: `npm run db:generate`, `npm run dev:clean`, and `npm run typecheck` passed in `webapp/`.
- **Playwright is pending:** config references `e2e/support/global-setup.ts` and `global-teardown.ts`, but commit `43d2e33` deleted the support directory. A prior setup exists in history before that commit. Current `.env` resolves to a Supabase host; it is not safe to use for E2E. No local PostgreSQL service, Docker, or WSL distribution is available. Restore/reuse historical fixture code only after checking its full safety and current schema compatibility, and provision an isolated local database before browser tests.
- Task 2 code review found no concrete defects. No migration, production DB access, remote push or deployment occurred. Free Trial implementation is authorized; approved rules are in `BUSINESS_RULES.md`. Broad Data Integrity implementation remains deferred until the Free Trial verifies and is separately authorized.

## Latest progress update (2026-11-30)

- Active workspace/branch/HEAD are unchanged: `G:\programming\zarabicschool`, `remove_overTime_addsomeFetueres`, `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`. No commit or new worktree was created; the source worktree remains preserved and inactive.
- SUP-01 verification rerun from the original checkout: focused Jest passed 1/1 with `DATABASE_URL=postgresql://test:test@127.0.0.1:65432/test` and `TEST_ALLOWED_DB_HOST=127.0.0.1`; its DB call is mocked and no server was listening. Changed-file ESLint and `git diff --check` passed.
- Prisma client generation, clean Next type generation and TypeScript check passed: `npm run db:generate`, `npm run dev:clean`, `npm run typecheck`. The initial post-generation typecheck exposed stale generated overtime route references; clearing only `.next` (generated build output) removed them.
- Playwright was not run. The configured global setup/teardown are missing, the support directory is absent, `.env` resolves to remote Supabase and there is no isolated local PostgreSQL service. No test contacted Supabase or production.
- Playwright 1.64.0 and Chromium are installed. `npx playwright test e2e/supervisor-change-requests.spec.ts --list` reproduced `Cannot find module './e2e/support/global-setup.ts'`. The historical setup passes ambient `process.env` to its fixture and has no local-database guard; the historical fixture also inserts an Application in the seed academy and imports a helper that is absent even in the parent commit. Historical `support/db.ts` also loads `.env` without a database-host guard. Do not restore or execute it unchanged. The transferred Supervisor E2E's Arabic accessible name was corrupted to `?` characters; it now matches the verified Arabic locale string `طلبات تغيير مواعيد الحصص`.
- No PostgreSQL server/client, Docker, WSL distribution, `sh.exe`, or `bash.exe` is available on PATH. The current Playwright config's server commands include `sh -c`, so Windows compatibility also needs resolution before browser runs.
- Completed documentation: Free Trial design/spec and implementation plan; Data Integrity/Duplicate Prevention design and preliminary, explicitly deferred plan; master task register reconciliation. See `docs/superpowers/specs/2026-11-30-free-trial-design.md`, `docs/superpowers/plans/2026-11-30-free-trial-implementation.md`, `docs/superpowers/specs/2026-11-30-data-integrity-design.md`, and `docs/superpowers/plans/2026-11-30-data-integrity-preliminary-plan.md`.
- Application implementation has not started yet. Next: start Free Trial Task 1 using the approved test-first plan while continuing to resolve Playwright infrastructure; do not use `.env`'s remote URL. Data Integrity implementation remains gated on verified Free Trial and separate authorization.

## Latest progress after Task 1 preflight

- Active workspace/branch/HEAD remain `G:\programming\zarabicschool`, `remove_overTime_addsomeFetueres`, `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; no commit or worktree was created. Existing dirty SUP-01/shared-context changes and both original patch files remain untouched.
- Task 1 was investigated and stopped before schema or application edits. `approveApplication` creates a new Student after checking username availability; it has no existing-account check. User email/phone are nullable, non-unique and can be household-shared. No identity-match criteria are approved, and automatic reuse/merge/deletion is prohibited. The approved no-duplicate outcome is therefore not safe to enforce without a defined identity-resolution rule. Full evidence: `.superpowers/sdd/2026-11-30-free-trial-implementation/task-1-report.md`.
- Ruling: hold automatic entitlement integration into account-provisioning paths until a safe identity-resolution rule/flow is defined. Cost if wrong: automatic trial eligibility for new registrations is delayed; this avoids granting trials to duplicate accounts or inventing identity rules. Trial Task 1 and dependent Free Trial work remain blocked; Data Integrity implementation remains separately deferred.
- Independent SUP-01 E2E correction: replaced the corrupted Arabic accessible name with the verified `supervisorDash.actionSessionChanges` translation. A static script confirmed both Arabic and English values match; targeted ESLint, `npm run typecheck`, `git diff --check` and edited-file whitespace scan passed. No browser test ran; missing setup/teardown and isolated DB remain blockers.
- No Free Trial code, migration, production data access, push, deployment or new worktree was used.

## 2026-11-30 — Remember Me verified; LOGIN_BLOCKED root cause unresolved

- Active workspace/branch/HEAD: `G:\programming\zarabicschool`, `remove_overTime_addsomeFetueres`, `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; no other worktree. Existing unrelated edits remain preserved.
- Free Trial and Data Integrity remain paused. Remember Me is implemented and available checks passed. LOGIN_BLOCKED has been traced to the login throttle, but the live bucket/device cause is not confirmed.
- Policy: unchecked and opted-out sessions remain 8 hours; opted-in TEACHER/STUDENT/GUARDIAN sessions use 30 days only when not required to change password. ADMIN, SUPERVISOR, forced-password-change, missing-role and unknown-role sessions remain 8 hours.
- The localized checkbox is unchecked by default and uses `Remember me` / `تذكرني`; only checked values are sent as the literal `"true"`. JWT expiry is role-aware, session-cookie `Expires` matches the JWT `exp`, and `session.expires` follows the policy deadline. Existing `isActive`, `sessionVersion`, password-change revocation, deactivation and logout paths were left intact.
- Verification: focused auth Jest passed 4 suites / 22 tests; full Jest passed 14 suites / 80 tests; `npm run typecheck`, changed-file ESLint, `npm run build`, and `git diff --check` passed. Tests used a localhost-only database URL guard.
- A direct Playwright browser check against a local Next.js server with only a dead localhost database URL passed for English/Arabic labels, unchecked state, LTR/RTL, 390px mobile overflow, and desktop rendering with dark color-scheme preference. It submitted no credentials and accessed no database. The configured full Playwright suite remains blocked: global setup/teardown are missing, the main config loads `.env` (remote Supabase), and its server commands assume `sh`.
- The three Remember Me test files are explicitly unignored in `webapp/.gitignore`; before that adjustment the broad `/tests/*` rule hid them from Git status.
- `LOGIN_BLOCKED` is logged at `webapp/lib/auth.ts:113-115` when any pair, IP, or username failure bucket is active (`webapp/lib/auth/login-throttle.ts:27-30`). Thresholds: 3 pair failures/15m → 15m block; 20 IP failures/10m → 10m block; 50 username failures/60m across IPs → 15m block. This runs before user lookup/password comparison, so the reported 401 is a rate-limit rejection, not a bad-password or browser-auth failure.
- The log does not identify which bucket blocked. Counters live in a process-local `Map`, so Vercel instances do not share state; repository launch notes already flag a shared store as a production requirement. `getClientIp` uses the rightmost trusted `X-Forwarded-For` hop (default `TRUSTED_PROXY_HOPS=1`), then `x-real-ip`; username normalization only trims and lowercases. No User-Agent/browser value participates in throttle keys. Vercel's request-header documentation says `x-forwarded-for` is the client's public IP and `x-vercel-forwarded-for` is equivalent; actual deployment headers/env and the blocked scope were not available to inspect.
- Do not change thresholds, disable scopes, or claim a device-specific fix without identifying the active bucket. No production logs/database were accessed; no deployment or push. New logging now records safe bucket diagnostics; pending approval to deploy and collect the next real blocked event.

## 2026-11-30 — Login throttle diagnostics prepared

- Implemented privacy-safe diagnostics at both early `[AUTH] LOGIN_BLOCKED` and canonical-account `[AUTH] USER_BLOCKED` checks. A generated UUID `requestId` is logged with static top-level reason `AUTH_THROTTLE_BUCKET_ACTIVE`; each active bucket has a static bucket label/reason, `failedAttempts`, and `remainingLockoutMs`. No username, email, phone, IP, password, token, cookie, or body is passed to the logger.
- Existing bucket behavior is unchanged: `login:pair:<trimmed-lowercase-identifier>:<client-ip>` blocks at 3 failures in a 15-minute window for 15 minutes; `login:ip:<client-ip>` blocks at 20 failures in 10 minutes for 10 minutes; `login:user:<trimmed-lowercase-identifier>` blocks at 50 failures in 60 minutes for 15 minutes. A block starts on the threshold-reaching failure; already-blocked requests are rejected before another failure is recorded and do not extend the block.
- Failure recording covers missing/inactive users and password mismatches. Successful login clears only the pair key. A new failure after the counter window ends starts a new count; expired blocks immediately stop blocking, while map cleanup is swept during later writes. The in-memory maps are cleared on process restart; test-only `resetRateLimits()` clears all counters.
- IP derivation: `getClientIp` selects the `TRUSTED_PROXY_HOPS`-th entry from the right of `X-Forwarded-For` (1–5, default 1), or the rightmost entry if fewer are present; then falls back to `x-real-ip` and finally `"unknown"`. Vercel documentation describes `x-forwarded-for` as the public client IP and `x-vercel-forwarded-for` as equivalent; the helper does not read `x-vercel-forwarded-for` directly. Compare deployed proxy chain and `TRUSTED_PROXY_HOPS` before drawing conclusions.
- Unrelated users/devices can share the IP bucket behind carrier NAT/shared Wi-Fi or when both supported IP headers are absent (`"unknown"`). Same normalized identifier shares the username bucket across IPs. Pair bucket requires the same normalized identifier and reported IP. Vercel instances do not share the process-local counters. The reported teacher's exact blocking scope remains unknown until these diagnostics are deployed and a subsequent event is observed.
- Tests: new `tests/login-throttle.test.ts` exercises all three scopes, shared/unknown IP, proxy-hop selection, normalized identifiers, simultaneous buckets, countdown/expiry, and redacted correlated logs. Final full Jest passed 15 suites / 88 tests; targeted suite passed 8/8; TypeScript, ESLint, production build and `git diff --check` passed. Full evidence is in `.superpowers/sdd/2026-11-30-login-throttle-diagnostics/progress.md`.
- Changes remain local and uncommitted. No production logs or database were accessed, no push/deployment was performed, and Free Trial remains paused. Deployment requires owner approval.

## 2026-11-30 — Authentication hotfix deployment preflight blocked

- The owner approved production deployment of Remember Me, LOGIN_BLOCKED/USER_BLOCKED diagnostics, and directly supporting auth fixes. This supersedes earlier blanket no-push/no-deploy restrictions for this auth-only task. Free Trial and Data Integrity remain paused.
- Production branch `main` was refreshed to `43b2eb32036e6d148c51fd298df9269eea803e18`; the active branch remains `remove_overTime_addsomeFetueres` at `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`. `git rev-list --left-right --count origin/main...HEAD` reports `3 35`. Current auth changes depend on `sessionVersion`, which is absent from the production branch's Prisma schema/auth implementation; the active branch cannot be pushed as an isolated auth hotfix.
- The deployment guide says pushing `main` triggers both Vercel and Railway. No Vercel CLI or linked `.vercel` project is available, and no Vercel-only workflow was identified. Since the auth hotfix does not require the Railway worker, deployment is blocked rather than risking an unrelated Railway release. No migration/environment variable was introduced by these auth changes.
- Fresh current-checkout verification: Jest 15 suites/88 tests passed; TypeScript, targeted ESLint, production build and `git diff --check` passed. This does not constitute verification against production `main`.
- `webapp/.gitignore` was expanded for generated screenshot, trace, and temporary test artifacts; permanent test sources remain trackable. Ignore checks covered screenshots, traces, temporary test paths, and `.env.test.local`.
- No commit, push, deployment, production login check, or health check occurred. All pre-existing unrelated changes remain in the working tree. Resume only after arranging a Vercel-only deployment route and validating a production-branch-compatible auth patch.

## 2026-11-30 — Default teacher rate implementation

- Active workspace/branch/HEAD: `G:\programming\zarabicschool`, `remove_overTime_addsomeFetueres`, `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`. No new worktree or commit. Remember Me/auth diagnostics, SUP-01, Free Trial/Data Integrity documentation, and all other pre-existing changes remain preserved.
- Implemented the additive default-rate/policy-event schema and migration, existing custom-rate event backfill, session-time custom/default resolver, source-aware ledger snapshots, exact major-to-minor conversion, Admin-only default/policy APIs, and custom-rate write updates. Report approval and settlement remain within the existing atomic transaction; missing rate remains an explicit error and there is no zero fallback.
- Admin payroll now loads applicable current rates and source, custom/default histories, and policy history. The Admin dashboard warns when no academy default is effective now and links to payroll settings. Missing-rate report review now shows localized Admin guidance with a settings link; Supervisors get non-financial Admin-intervention guidance and no payroll-settings link.
- Localization added for payroll settings, source/history, dashboard warning, confirmation and missing-rate approval errors. Focused locale JSON parsing and key parity for `payroll`, `adminDash`, and `reportsQueue` passed. A whole-file parity check still finds the unrelated pre-existing missing Arabic key `legal.terms.sections.3.body.1`; this was not changed.
- Permanent payroll regression tests are now explicitly unignored by `webapp/.gitignore`; generated build outputs remain ignored.
- Fresh verification: 7 focused Jest suites / 34 tests passed; `npm run typecheck`, targeted ESLint, `npx prisma validate`, `npx prisma generate`, `npm run build`, relevant-locale parity and `git diff --check` passed. Test database environment variables were overridden with a dummy localhost URL (`127.0.0.1`); no DB connection or migration was used.
- Not verified: PostgreSQL migration execution/data preservation, real transaction rollback-and-retry, concurrent approvals, or Playwright. No isolated local PostgreSQL service is available; configured Playwright support is missing and `.env` targets remote Supabase, which was not used. Approval-seam Jest tests are mocked and do not replace database integration.
- Migration `20261130171500_default_teacher_hourly_rate` is required before application deployment. After migration, Admin must configure the real academy amount, currency and effective date; choose a historical date only for unpaid sessions. Do not recalculate already approved earnings. No production DB access, migration, push or deployment occurred.
- Payroll code review is complete. It found pending earnings could double-count group reports/already-credited sessions and approval UI forced EGP; both are fixed, and follow-up review found no remaining material issue. Free Trial and Data Integrity remain paused pending owner direction.

### Final verification update

- The optional-custom-rate path is now covered: Admin may create a teacher or approve a pending teacher without a custom rate, allowing the academy default policy to apply. Supplied invalid rates remain rejected; Arabic/English UI copy explicitly explains the blank/default behavior.
- Red/green evidence for the creation regression: with `teacherCreateSchema.rate` temporarily required, the new route test failed as expected (HTTP 400 instead of 201); restoring the optional schema made it pass.
- Code-review follow-up fixed pending teacher earnings overcount: group reports are deduplicated by session and sessions with an existing `SESSION_CREDIT` are excluded. Pending-teacher approval now submits the selected EGP/USD custom-rate currency. Regression coverage includes deduplication, credited-session exclusion, approval currency, optional rate for Admin create/approval, invalid rate rejection, and Supervisor custom-rate rejection.
- Fresh verification on 2026-11-30: focused payroll/report Jest 10 suites / 44 tests passed; full Jest 25 suites / 132 tests passed using only a dummy localhost `DATABASE_URL` and `TEST_ALLOWED_DB_HOST=localhost`. TypeScript, targeted ESLint, Prisma validation, production build, locale parity for `payroll`, `adminDash`, `reportsQueue`, and `management`, and `git diff --check` passed.
- The default-rate plan records implementation and available checks. Review is complete with no remaining material finding. A pending estimate may be briefly stale if another approval creates a credit after the page reads the ledger; this is display-only, and settlement idempotency remains authoritative. Migration execution against PostgreSQL, actual transaction rollback/retry and concurrency, and Playwright remain unverified. No isolated PostgreSQL service or safe configured Playwright global setup is available; `.env` was not used for database tests.
- Required before production use: apply the additive migration in the intended environment, then have an Admin configure the real rate, currency, and effective date (backdate only to cover unpaid sessions). No migration was applied; no production DB access, data change, push, or deployment occurred. Free Trial and Data Integrity remain paused pending review/verification and owner direction.

## 2026-12-02 baseline and first Guardian slice

- Checkout: `0b97d2c` on `remove_overTime_addsomeFetueres`, with seven pre-existing documentation edits preserved. The current source includes the Guardian and Student trial cards, the shared Admin/Supervisor trial queue, scheduling, report review, disposition, conversion and notification jobs. Their presence does not close the runtime gates.
- Disposable PostgreSQL 17.12 is bound to `127.0.0.1:55439`. Both database URLs were set and checked against `zarabic_qa_trial`. `prisma migrate deploy` applied all 51 existing migrations to the empty database. Catalog checks confirmed the three existing trial partial indexes and the `trial_events.event_type` column.
- `node node_modules/@playwright/test/cli.js test -c playwright.trial.config.ts -g '390px' --reporter=line` runs from the login form with synthetic Guardian, sibling, Supervisor, teacher and existing conflicting class fixtures. The sandbox SWC cache required an approved host execution. The first Arabic browser run exposed Prisma P2028 in Guardian trial materialization. The dashboard now scopes trial reads and writes to the selected child. Browser rerun and desktop verification remain open.

## 2026-12-02 continuation checkpoint

Stopped at the owner's request on `remove_overTime_addsomeFetueres` at `0b97d2c` plus local changes. Preserve the original checkout and the existing documentation handoff.

- Implemented the first Guardian slice in `webapp/app/[locale]/guardian/page.tsx` and `webapp/lib/trials/dashboard.ts`. The trial card now follows the selected child, sibling links disable prefetch, and the dashboard reuses an available entitlement without repeating the eligibility lookup. Removed a redundant wrapper that referenced the missing `dashboard.guardian.trialSection` key in both locales.
- Added `webapp/playwright.trial.config.ts` and `webapp/e2e/free-trial.spec.ts`. The suite signs in through the real login UI, uses a separate synthetic academy per case, and checks two children, a seeded overlapping class, HTTP responses, selected-child rendering and persisted booking rows at 390px and 1440px.
- Verified all 51 existing migrations on empty PostgreSQL 17.12, the three trial partial unique indexes and `trial_events.event_type`. The four existing trial Jest suites passed 19 tests. TypeScript passed before the last dashboard optimization. `git diff --check` passed.
- The first browser runs reached the local login and Guardian dashboard. Prisma P2028 first occurred during trial materialization and then recurred on a redundant eligibility query. The latest dashboard optimization followed that reproduction. The rerun was interrupted at the owner's request. The successful booking, real HTTP 409 and localized recovery still need browser evidence. Desktop and phases 2 through 7 remain open. See `webapp/.next/dev/logs/next-development.log` for the last reproduction if it has not been replaced.
- The database was stopped cleanly. From `webapp`, restart it in a dedicated terminal with `& ./e2e/.run/package/native/bin/postgres.exe -D ./e2e/.run/trial-pgdata -h 127.0.0.1 -p 55439`. The binary archive and initialized data directory are already in the ignored `e2e/.run` folder. On this Windows sandbox, `pg_ctl start` failed with restricted-token error 87, while the foreground command worked. The browser runner needed approved host execution because SWC rejected the sandbox cache owner.
- Before any connecting command, set and verify both `DATABASE_URL` and `DIRECT_URL` as `postgresql://trial_qa@127.0.0.1:55439/zarabic_qa_trial`. Run `node node_modules/@playwright/test/cli.js test -c playwright.trial.config.ts -g '390px' --reporter=line`, then run the 1440px tests after the mobile workflow passes. The legacy Playwright configuration still refers to missing setup files and can inherit real provider configuration.
- Source inspection found that the staff scheduling fallback references a missing `trialManagementUI.requestFailed` translation, and the shared trial staff page fetches conversion data for Supervisor. Reproduce the conflict in the browser and inspect the serialized Supervisor payload before closing those gaps. No commit, push, deployment, live message, live payment or production data access occurred.
