# Handoff

## Teacher experience redesign (2026-12-10) — uncommitted, awaiting owner review

From the browser audit of 2026-12-09 (report https://claude.ai/artifact/F6uHVzqesRb89qB6fZRKfR; owner answers in
DECISIONS "Teacher UI/UX audit decisions"). Display and navigation only: no attendance, payroll, credit, report-lock or
permission rule changed; no migration.

- **Done:**
  - **Navigation:** Home · My schedule (Today & tomorrow | Week) · Reports (To write | Monthly | History |
    Indicators) · My earnings, plus a "More" group. Phones get a bottom tab bar. `/teacher/calendar` redirects
    to the Week tab.
  - **Home:** next class first, today with one state and action per class, one "due to you" line, 7-day strip;
    the analytics table and calendar are gone.
  - **Schedule card:** one state-driven action; the report button only appears after the class ends.
  - **Report form:**
    - session date and time in the header;
    - attendance as two buttons with no preset answer (still frozen after the first submit);
    - inline field errors with focus;
    - session issues folded;
    - localized file picker;
    - sticky submit;
    - "next report" after a successful submit.
  - **Earnings:** a summary plus a month-grouped ledger that fits a phone; "Session pay" wording.
  - **History, Indicators and Monthly:** regrouped as described in PAGE_INVENTORY.
  - **Language and display:**
    - Western digits everywhere in Arabic (`ar-EG-u-nu-latn`, app-wide);
    - Arabic currency sign `ج.م.`;
    - readable zone labels (`lib/schedules/zone-label.ts`);
    - one status glossary;
    - neutral Arabic teacher copy (no gender is stored).
  - **Errors and accessibility:**
    - localized HTML 429 page for page loads (`lib/rate-limit-page.ts`);
    - complaint form shows its own validation;
    - input borders ≥3:1;
    - gold focus ring on the sidebar;
    - locale switcher class conflict fixed;
    - 44px targets on the changed controls.
- **Not done:**
  - **T-054** (form labels in the interface language) conflicts with the Session 1 rule that the report form
    follows the report language. Only the banners' direction was fixed.
  - Native date inputs still show the browser's format (T-039/T-115).
  - Read-only summary for a submitted report (T-059).
  - 404 inside the shell (T-030).
  - Subject icons and brand token alignment (T-124/T-126).
  - Skeletons; account field order and zone names (T-129–T-131).
  - Complaint history (T-133).
  - Login recovery contact (T-146).
  - The old `week-calendar.tsx`, which student and guardian still use, keeps its bidi issue (T-067 applies there).
- **Verification:**
  - Jest: 79 suites / 514 tests.
  - `tsc` and ESLint clean.
  - `next build` passes.
  - Impeccable detector clean on the changed files.
  - Browser check (production build, disposable local PostgreSQL) at 390 and 1440 in ar and en: no horizontal
    overflow on any teacher page; payroll is 390 wide at 390.
  - E2E not run.

## Teacher My Schedule (2026-12-09)

Implemented with Session Issues. Files: `webapp/lib/sessions/teacher-schedule.ts` (new),
`webapp/app/_components/sessions/teacher-session-card.tsx` (new), `webapp/app/[locale]/teacher/sessions/page.tsx`,
`webapp/app/[locale]/teacher/students/[studentId]/sessions/page.tsx` (new), `messages/{en,ar}.json`, tests
`teacher-schedule.test.ts`, `teacher-schedule-pages.test.tsx` (new) and `trial-role-surfaces.test.tsx` (mock for the
new student-list query). Verification before release: full Jest 71 suites / 488 tests (none skipped), ESLint whole
project 0 problems, `tsc` clean, `next build` passes. Browser/E2E not run (by instruction).

## Session Issues (2026-12-09)

DECISIONS "Session Issues". Files: `webapp/lib/reports/session-issues.ts` (new: ids, read/normalize, API schema),
`lib/reports/report-language.ts` (5 language packs), `lib/validation/management.ts`,
`app/api/sessions/[id]/students/[studentId]/report/route.ts` (normalized write; empty clears),
`app/[locale]/teacher/sessions/[id]/report/report-form.tsx` + `page.tsx` (checkboxes, details, read-only older entries),
`app/_components/reports-queue/reports-queue-panel.tsx` (labels instead of raw keys), `messages/{en,ar}.json`, three new
test suites (allow-listed). Verified: `tsc`, ESLint on touched files, 8 focused suites / 63 tests. Not verified: browser
rendering (no E2E by instruction). No migration.

## Resume point (2026-12-09 — Batch 6 WAHA GOWS implemented locally, awaiting owner cutover)

Authority: DECISIONS "Batch 6". Spec/plan: `docs/superpowers/specs/2026-12-09-batch-6-waha-design.md`,
`docs/superpowers/plans/2026-12-09-batch-6-waha.md`. **Owner runbook (env matrix, interim gate, cutover, failed-job
recovery, cleanup inventory): [`docs/specs/batch-6-waha-cutover.md`](../specs/batch-6-waha-cutover.md).** Nothing
committed, pushed, migrated or deployed. No migration in Batch 6.

- **Done (B6-01…B6-10):** WAHA adapter (`lib/messaging/waha-provider.ts`, `waha-config.ts`, `errors.ts`); gateway
  supervision policy/monitor/store (`gateway-state.ts`, `gateway-monitor.ts`, `gateway-store.ts`; state in
  `academy_settings` key `whatsapp_gateway_state`); worker gate + mid-tick stop + restriction pause
  (`lib/worker/notifications.ts`); HMAC-SHA512 webhook with forward-only ack mapping and ordered session status
  (`app/api/whatsapp/status/route.ts`); Admin health probe + "Resume sending" route; WhatsApp page status panel and
  Admin dashboard banner (AR/EN); failed-job audit/recovery (`lib/messaging/failed-recovery.ts`,
  `scripts/whatsapp-failed-audit.ts`); OpenWA adapter/sessions/url files, env names, backup-session UI, Playwright
  OpenWA server removed. Business rules, schedules, throttles, retry delays and copy of messages unchanged.
- **Verification (2026-12-09):** `tsc` clean; ESLint on every touched file 0 problems; Jest 65 suites / 428 tests
  (8 new suites, 83 tests; mocked HTTP/Prisma); `next build` passes. Release-prep follow-up (same day): acceptance no
  longer writes `delivery_status` (history "Accepted by gateway"); one new suite; only the affected suites were re-run. Not verified: a real WAHA instance (no Railway
  access from here), the GOWS send-id ↔ ack-id match, Railway private networking, the rendered UI in a browser.
- **Interim hold gate:** only for a worker build containing `18911a8` (every commit on
  `origin/remove_overTime_addsomeFetueres` since 2026-11-29 does; `origin/main` `43b2eb3` does not). Check the deployed
  SHA first (runbook Phase A); Railway variable changes apply only through a redeploy.
- **Commit separation:** exact, dry-run-verified plan in `.superpowers/sdd/2026-12-09-batch-6/split/STAGING-PLAN.md`
  (Batch 5 versions of the mixed files go to the index only). Files carrying both batches (13, including the new
  Batch 5 file `webapp/lib/sessions/history.ts`): `webapp/lib/worker/notifications.ts`, `webapp/messages/en.json`, `webapp/messages/ar.json`,
  `webapp/app/[locale]/admin/page.tsx`, `webapp/app/_components/whatsapp/whatsapp-admin-panel.tsx`, `webapp/.gitignore`,
  `webapp/prisma/schema.prisma` (comment only), `docs/context/DECISIONS.md`, `HANDOFF.md`, `ARCHITECTURE_MAP.md`,
  `CURRENT_STATE.md`, `docs/specs/openwa-event-bridge-recovery.md`. Everything else in the runbook/plan file lists is
  Batch 6 only.
- **Open owner question:** "daily reminders at 12:00 PM" vs the implemented midnight plan/08:00 cut-off (DECISIONS).
- **Cleanup** (local clones, patches, OpenWA Railway service, local `OPENWA_*` secret lines) waits for a verified
  cutover and explicit approval — inventory in the runbook §7.

## Resume point (2026-12-09 — Batch 5 closed in the working tree, awaiting owner approval)

Authority: DECISIONS "FINAL DIRECTIVE — Complete and Close Batch 5" (D1–D7) plus the earlier Batch 5 decisions it does not
supersede. Nothing is committed, pushed, migrated on the shared database or deployed. Ledger:
`.superpowers/sdd/2026-12-08-batch-5/progress.md` (final table B5-01 … B5-35).

- **Pending migrations (verified with `prisma migrate status` against the shared DB on 2026-12-09: 60 found, 7 pending before
  today's two were added).** Apply in this order (Prisma enforces it):
  1. `20261208120000_session_original_start`
  2. `20261208130000_attendance_makeup_reopening`
  3. `20261208140000_batch5_enum_values` (enum values only; cannot be removed later — harmless)
  4. `20261208150000_report_history`
  5. `20261208160000_low_credit_payment_links`
  6. `20261208170000_application_recommendation`
  7. `20261208180000_earnings_inquiries`
  8. `20261209100000_tenant_isolation_triggers` (49 same-academy triggers; no data change)
  9. `20261209110000_batch5_query_indexes` (7 plain indexes; brief write lock per table while building)

  All additive: no DROP, no data rewrite, no NOT NULL on existing columns. The new code reads the new columns, so apply all
  nine before deploying the build.
- **Before migrating:** take a Supabase backup/snapshot (or `pg_dump --format=custom` with the direct URL) and note its time;
  run `docs/specs/tenant-isolation-audit.sql` (read-only) and confirm every count is 0 (a non-zero count means existing
  cross-academy rows; send the counts, not the rows).
- **Release steps (owner):** stop the worker → `npx prisma migrate deploy` (direct URL) → `npx prisma migrate status` (no
  pending) → `npm run db:verify` (read-only, expect 31/31) → deploy the build → start the worker. Auto-MISSED records its
  activation time per academy on its first run; earlier sessions are never touched. The group switch defaults to OFF; the
  group payroll policy defaults to ALL_ATTENDED (= current behavior).
- **Rollback:** a failed migration changes nothing (one transaction per migration) → fix, then
  `npx prisma migrate resolve --rolled-back <name>` and deploy again. After success, roll back the application by redeploying
  the previous build and keep the schema (old code ignores the new columns and tables). Caveat: once rows use new enum values
  (`REOPENED` reports, new trial events, new security actions) the previous Prisma Client may fail to read those rows — roll
  forward instead, or restore the backup to a new database. Never edit applied migrations.
- **Verification (2026-12-09):** `tsc` clean; full-project ESLint 0 problems (the earlier native crash is gone after the
  dependency updates); Jest 57 suites / 345 tests (mocked); `next build` on Next 16.4.6; disposable PostgreSQL 17.12:
  all 62 migrations from empty, upgrade on a populated pre-Batch-5 database, 25/25 real-DB invariant/concurrency/tenant
  checks, `db:verify` 31/31, no schema drift (only the 19 known cosmetic renames).
- **Not verified:** browser/E2E (deferred by the owner); behavior against the real shared data (migrations not applied by the
  agent); I-9/I-10 under real concurrency.
- **Dependencies:** audit went from 32 findings (1 critical) to 21 (0 critical). Remaining: `effect` (high) through the
  Prisma CLI only and the Jest tooling chain (moderate); fixes would need a Prisma or Jest downgrade (refused). Recheck when
  Prisma ships a patched 7.x.
- **Local tooling:** the disposable PostgreSQL lives in the session scratchpad (port 55432); it is not part of the project.
- **Next after approval:** commit (Batch 5 features and the dependency update as separate commits), owner migration and
  deploy, then the OpenWA task.

## OpenWA incident (2026-12-09) — deferred, separate task

Recorded in `docs/specs/openwa-event-bridge-recovery.md` ("Incident 2026-12-09"): WhatsApp Web connected, the
event bridge failed to attach (`ready_reconcile_bridge_dead`), engine error with `engineLoaded: false`, the
session was marked failed and the owner recreated and paired it manually. Investigate only after Batch 5 is
finalized and approved; keep OpenWA changes out of the Batch 5 commit.

## Resume point (2026-12-09 — "Complete Batch 5", all phases A–F)

Authority: DECISIONS "Owner decisions E1–E3" plus A1–A12 and Q1–Q20 where they were not superseded. Nothing is committed, pushed, migrated or deployed. Ledger: `.superpowers/sdd/2026-12-08-batch-5/progress.md` (phase boundaries A–F).

- **Migrations prepared, NOT applied. Apply in this order before deploying:**
  1. `20261208120000_session_original_start`
  2. `20261208130000_attendance_makeup_reopening`
  3. `20261208140000_batch5_enum_values` (enum values only)
  4. `20261208150000_report_history`
  5. `20261208160000_low_credit_payment_links`
  6. `20261208170000_application_recommendation`
  7. `20261208180000_earnings_inquiries`

  All are additive. The code reads every new column and table, so deploy only after all seven are applied.
- **Verification (2026-12-09):** `tsc` clean; ESLint clean on all changed files; 33 focused suites / 210 tests (Prisma mocked: logic only, no database constraint exercised); `next build` passes after the one-time Next.js security notice; `git diff --check` clean.
- **Not verified:** applying the migrations to a real database, the schema-vs-migration diff, and real concurrency (PostgreSQL binaries missing; install needs approval). No browser or E2E check.
- **Release steps:** stop the worker → apply migrations 1–7 → `prisma generate` → deploy the app → start the worker. On its first run, auto-MISSED records its activation time per academy; sessions that ended before that time are never touched.
- **Next.js (B5-19), proposal only:** installed 16.4.3 is affected by 7 moderate advisories, all fixed after 16.4.4. Recommended: `next@16.4.6` + `eslint-config-next@16.4.6` (same minor; React 19.2.8 within its peer range; Node ≥ 20.9 satisfied). npm suggests 16.5.1, a minor upgrade that is not needed. Awaiting approval.
- **Other audit findings (not Batch 5):** critical `cross-spawn` and high `ws` (transitive, fixable without a major bump); high `prisma`/`@prisma/config`/`effect`, where npm's proposed fix is a major downgrade to 6.12.0 — do not apply. Needs an owner decision.
- **Problems met:** the shell failed to parse long inline scripts (edits ran from script files instead); `prisma format` realigned the whole schema (rebuilt from `HEAD` with additive lines only); one Python edit converted many working files to LF (content unchanged; `core.autocrlf=true` normalizes them).

## Resume point (2026-12-08, late evening — attendance, makeup and expiry)

Authority: DECISIONS "Attendance, makeup and expiry directive" (A1–A12, supersedes Q1/Q2 pay) and BUSINESS_RULES "Batch 5 rules → Outcomes". Everything below is **uncommitted**.

- **Done in code (locally verified):**
  - B5-02 follow-ups: trial panel shows localized window errors with the last allowed day, and an Admin override field.
  - B5-03: student attendance correction after settlement and teacher attendance (`lib/attendance/correction.ts`, routes `…/attendance-correction`, `…/teacher-attendance`). A Supervisor may confirm attendance after an expired report (A8).
  - B5-04/B5-05: makeup rules in the shared replacement service (chain-root window, one outstanding makeup, Admin override, package approval), student-absent sources, the group pay rule (A6), and the makeup queue with expired windows (R11).
  - B5-06: automatic MISSED worker step (`lib/worker/auto-missed.ts`) and the report-time reconciliation.
  - B5-07: report reopening (`lib/reports/reopening.ts`, `/api/reports/reopen`), teacher request on the report page, staff decision on the session page.
  - UI: lifecycle state badges (`lib/sessions/lifecycle-state.ts`) and actions on `/admin/sessions/[id]` (Admin and Supervisor), plus makeup and reopening cards on both homes. AR/EN copy.
  - Five new notification kinds with worker text and inbox links.
- **Migrations prepared, NOT applied — apply in this order before deploying this code:** `20261208120000_session_original_start`, then `20261208130000_attendance_makeup_reopening`. Both are additive. The code reads the new columns and table, so deploying without them fails.
- **Verification:** 17 focused suites / 120 tests (Prisma mocked, dummy localhost URL), `tsc`, ESLint on all changed files, `next build`, `git diff --check`. **Not done:** applying the migrations to a disposable database and the schema-vs-migration diff. The packaged PostgreSQL binaries in `webapp/e2e/.run/package/native` are gone. No E2E or browser check.
- **Partial / next:** teacher, guardian and student surfaces show only the report-page states; dashboard-wide lifecycle badges for those roles (B5-26) remain. The 11:00 PM digest (B5-08), low credit (B5-09), payment links (B5-10), security (B5-16…18), report history (B5-21), inquiries (B5-23) and the Next.js upgrade (B5-19, deferred to the end of Batch 5) are pending.
- **Problems met:** `prisma format` realigned the whole schema; it was rebuilt from `HEAD` with only additive lines. Bash heredocs failed on some long scripts, so edits ran from Python files. The git-ignored `tests/trial-session-reassignment.test.ts` is missing from disk.

## Resume point (2026-12-08, evening)

- Environment recovered: Node 26.14.0, npm 12.2.3, dependencies reinstalled by the owner, Prisma Client 7.10.1 generated into `webapp/generated/prisma`, `tsc` and `next build` pass. `next build` stops once with the Next.js security notice (16.4.3) and passes on retry; the upgrade (Q12) is still pending owner approval.
- Group sessions: kept, behind the Admin Accounts toggle (committed in `a60c3b1`). The removal migrations and G1/G2 are historical.
- Owner reports `20261208100000_session_events` applied and migration status clean (not re-checked by the agent: `.env` points to remote Supabase).
- **B5-02 implemented, uncommitted:** reschedule window (Q5) — see DECISIONS "B5-02 reschedule window". New migration `20261208120000_session_original_start` (one nullable column) is **prepared, not applied**; apply it before deploying this code (the PATCH route and Sessions page read the column).
- Lost local file: the git-ignored `tests/trial-session-reassignment.test.ts` listed in the Batch 5 ledger is no longer on disk.
- **Next:** B5-03 attendance model and correction, then B5-04 makeup settlement (independent review and disposable DB per Q17/Q20).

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
- **Next action (superseded by the resume point above):** Phase 3 — B5-02 one-calendar-month reschedule window, then B5-03 attendance, B5-04 makeup settlement. The B5-02 time zone follows Q5 (academy time zone), not the session's own zone.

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
