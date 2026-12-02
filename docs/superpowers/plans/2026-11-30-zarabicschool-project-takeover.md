# ZarabicSchool Project Takeover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the newly approved trial workflow and finish role-focused dashboard, UI, accessibility, responsive and efficiency improvements using the existing ZarabicSchool architecture.

**Architecture:** Extend the existing Next.js App Router, role-checked APIs, Prisma/PostgreSQL models, session scheduling, per-student reports/attendance/settlement, shared dashboard components and `next-intl`. Trial-specific additive records link to normal SessionStudent rows so trials never enter paid-credit accounting; the approved lifecycle and technical proposal are in the Free Trial spec.

**Tech Stack:** Next.js 16 App Router, React, TypeScript, Prisma 7, PostgreSQL, Zod, Tailwind CSS, `next-intl`, Jest, React Testing Library and Playwright.

**Spec:** `docs/context/PROJECT_CONTEXT.md`, `docs/context/BUSINESS_RULES.md`, `docs/context/DECISIONS.md`, `docs/specs/deferred-dashboard-improvements.md`, and relevant phase specs named below.

## Owner execution addendum (2026-11-30; authoritative over the historical gates below)

- Active workspace is the original checkout `G:\programming\zarabicschool` on `remove_overTime_addsomeFetueres`; no more worktrees. SUP-01 was checkpointed in the source worktree at `8af2bbe8b9b53a0576a8a76fa3e53aa1e1cda93e` then transferred into this checkout.
- SUP-01 is **IMPLEMENTED — AVAILABLE CHECKS PASSED — E2E VERIFICATION PENDING**. Focused Jest 1/1 passed with `DATABASE_URL` and `TEST_ALLOWED_DB_HOST` restricted to `127.0.0.1`; changed-file ESLint and `git diff --check` passed. `npm run db:generate`, `npm run dev:clean` and `npm run typecheck` passed after clearing stale generated Next routes. Do not use the configured Supabase `.env` for tests.
- Owner-approved trial product rules are captured in `docs/context/BUSINESS_RULES.md`. This approval supersedes all historical trial-policy blockers and the older no-trial scope decision. Implement the technical design in the new spec/plan; do not ask for a second general approval.
- Current sequence: (1) Free Trial specification and task plan, Data Integrity specification/preliminary plan, and this register are complete; (2) restore/reuse compatible Playwright support only after its full DB safety is verified and establish an isolated local PostgreSQL service; (3) implement Free Trial in reviewed, test-first vertical slices while resolving E2E infrastructure; (4) verify all five roles and ar/en desktop/mobile behavior; (5) update Shared Context and SDD evidence after each phase. Data Integrity implementation remains deferred until the Free Trial is verified and separately authorized.
- Local test execution and the Free Trial implementation are explicitly authorized. Browser tests and migrations remain restricted to an isolated non-production database. No support file or test may inherit the remote Supabase URL from `.env`.
- Safe database constraint: never test against production or the configured Supabase host. No schema deployment, push or production deployment.

## Owner execution and policy addendum (2026-12-01; supersedes stale pause/status text below)

- The owner has authorized immediate continuation of the existing Free Trial implementation in the original checkout. No further general approval is required. Existing eligible Students are included regardless of registration date; this supersedes the older no-backfill default and identity blocker for persisted Student records. It does not allow matching public Applications by contact details.
- Free Trial is the active P0 implementation phase. Preserve working trial schema/backend/payment and payroll integration; close only the existing-Student eligibility and role-UI gaps, then verify the complete workflow before starting broader Data Integrity/dashboard-improvement phases.
- Permanent feature rule: backend-only delivery is incomplete. Every approved workflow must be discoverable through normal navigation; Admin management is actionable, Supervisor operations are authorized and finance-free, and every visible action calls real backend behavior. Do not claim completion while essential integration tests remain blocked.
- Permanent DB rule: keep Prisma schema, generated Client, migration SQL and actual structure consistent. Never rewrite applied migrations, weaken integrity constraints or make destructive cosmetic changes. Preserve payroll FKs/indexes and `TrialEvent.eventType` mapped to `event_type`; review every new migration. No production data changes or production migration without separate authorization.
- The 2026-11-30 payroll implementation has passed its available unit/static checks; database-backed migration/concurrency and Playwright checks remain pending. Its historical stage is not a reason to keep Free Trial paused.

## Owner-approved payroll safeguards phase (2026-11-30)

Historical phase. The approved policy and implementation sequence are in `docs/specs/default-teacher-hourly-rate.md` and `docs/superpowers/plans/2026-11-30-default-teacher-hourly-rate.md`. Available checks passed; preserve the remaining database/browser verification gates below.

| ID | Priority | Dependencies | Status | Acceptance |
|---|---|---|---|---|
| PAY-01 | P0 | — | Implemented; PostgreSQL migration execution pending | Additive, backwards-compatible academy default-rate and teacher policy-event history; backfill current custom rates without changing old rates/earnings |
| PAY-02 | P0 | PAY-01 | Implemented; DB-backed atomicity/concurrency checks pending | Resolve session-time custom/default rate, persist source and applied-rate FK, retain atomic approval/settlement and exactly-once credit |
| PAY-03 | P0 | PAY-01, PAY-02 | Implemented and verified | Normalize Admin custom/default rate input/display to major currency units and integer minor-unit storage; add explicit return-to-default events; custom rate optional when academy default applies |
| PAY-04 | P0 | PAY-01, PAY-02 | Implemented and verified | Admin-only default rate/history/current-source UI, missing-default dashboard warning, localized Admin link and Supervisor non-financial intervention |
| PAY-05 | P0 | PAY-02, PAY-03, PAY-04 | Available checks pass; PostgreSQL/Playwright pending | Verify failed approval rollback/retry, effective dates, no duplicate/unapproved credit, roles/academy scope, EGP conversion, and regression payroll |
| PAY-06 | P0 | PAY-05 | Code review resolved; DB/Playwright checks pending | Run safe applicable checks, code review, document migration/production Admin setup; no production DB/migration/push/deploy |

Review found and the implementation fixed pending earning overcount for group reports and already-credited sessions; pending teacher approval now honors selected custom-rate currency. Follow-up review found no remaining material issue. Fresh verification on 2026-11-30: focused payroll/report Jest 10 suites / 44 tests and full Jest 25 suites / 132 tests passed using a dummy localhost URL; TypeScript, targeted ESLint, Prisma validation, production build, relevant locale parity and `git diff --check` passed. No PostgreSQL migration, production DB, push or deployment was used. A pending estimate may display stale briefly if approval credits concurrently after the page reads the ledger; settlement remains idempotent. Playwright/database-backed checks remain open; see `docs/context/CURRENT_STATE.md` and `docs/context/HANDOFF.md`.

Preserve all existing commits and dirty changes. Use only an isolated non-production database for tests that may initialize Prisma; never load the configured remote Supabase `.env` for database tests. The owner has now directed Free Trial to resume.

## Global Constraints

- "No OTP implementation."
- "No authentication redesign."
- "No new teacher incentives."
- "No overtime compensation."
- "No Codex usage."
- "No Antigravity delegation."
- "No destructive database migrations."
- "No production data modifications."
- "No production deployment."
- "No remote push without approval."
- Reuse existing architecture and components.
- Do not invent undocumented business rules.
- Keep Arabic RTL and English LTR; preserve key parity in `webapp/messages/ar.json` and `webapp/messages/en.json`.
- The Supervisor must never receive financial fields; enforce this in server data selection and APIs, not only in the UI.
- Focused local test execution and Free Trial implementation are authorized by the owner. Never apply a migration to production; any schema change must be additive, backwards-compatible, and validated only against an isolated non-production database.
- Never infer attendance from Zoom activity. Preserve academy scoping, append-only financial history, student-data privacy, same-origin checks, and existing idempotency/transaction boundaries.
- Do not report a feature complete until every authorized role workflow is discoverable and actionable and essential integration tests are no longer blocked.
- Never edit a previously applied migration, weaken existing constraints, or make destructive schema changes to remove cosmetic differences. Preserve payroll foreign keys/indexes and `TrialEvent.eventType` → `event_type`.

## Approaches

1. **Dedicated additive trial records linked to existing sessions (selected):** record entitlement, request, occurrence, decision and conversion state separately; connect the trial to the ordinary SessionStudent and reuse scheduling, reports, attendance, Zoom and payroll. This prevents paid-credit leakage and preserves history.
2. **Use Subscription/SessionReservation as a free credit:** rejected because trial activity would enter paid-credit accounting and could accidentally create a deduction or subscription.
3. **Track trials only as Application JSON or Admin notes:** rejected because it cannot reliably enforce entitlement, duplicate prevention, per-student attendance or conversion.

The approved rules and policy boundaries are in `docs/superpowers/specs/2026-11-30-free-trial-design.md`; no second general approval is required.

## Review Focus

1. A previously registered Student with no paid/trial history remains eligible, while paid history/previous trials exclude automatic eligibility regardless of remaining credits; test this in the Free Trial continuation.
2. Group completion or absence affected another student or wrote money incorrectly: test per-student outcomes, approval, rollback and the approved trial settlement behavior in `TR-03`.
3. Trial conversion replay created duplicate enrollment, invoice or credit: test idempotency and authorization in `TR-04`.
4. Supervisor receives financial data or can grant exceptional entitlements: test finance-free response and Admin-only permission on the staff UI/API.
5. Student/Guardian/Teacher actions are missing or leak another student's data: test navigation, relationships, report reuse and locale/direction across all five roles.

---

## Task Register

| ID | Priority | Depends on | Status | Deliverable |
|---|---|---|---|---|
| BASE-01 | P0 | — | Partial; browser verification pending | Verify overtime removal and committed Supervisor Zoom alerts without changing historical records |
| TR-01 | P0 | — | Done | Approved Free Trial spec/rules and task-level plan |
| SUP-01 | P1 | BASE-01 | Implemented; available checks pass; E2E pending | Pending rescheduling action, preserving Zoom and late-report actions |
| E2E-01 | P0 | — | Blocked: no isolated DB/runtime; historical fixture unsafe | Reuse installed Playwright/browser; restore only a fail-closed, schema-compatible fixture and verify Supervisor/Zoom flows |
| TR-02 | P0 | TR-01 | Core backend implemented; existing-profile eligibility verification remains | Student/Guardian request, operator scheduling and trial association |
| TR-03 | P0 | TR-02 | Core settlement/disposition implemented; fresh regression verification remains | Trial report, attendance, cancellation and no-show disposition |
| TR-04 | P0 | TR-02, TR-03 | Conversion implemented; actionable staff management UI incomplete | Admin/Supervisor trial operations and confirmed-payment conversion |
| DI-01 | P2 | TR-04 | Spec/plan recorded; implementation deferred until Free Trial completion | Evidence-first Data Integrity and Duplicate Prevention, after separate authorization |
| ADM-01 | P1 | BASE-01 | Ready after rule decisions | Actionable Admin follow-up dashboard |
| TCH-01 | P1 | BASE-01 | Ready after draft policy | Teacher My Day and report/request actions |
| FAM-01 | P1 | BASE-01 | Ready after trial rules for trial-specific UI | Student and Guardian next steps |
| HIST-01 | P2 | BASE-01 | Ready after audit-gap review | Role-safe session history |
| UX-01 | P1 | SUP-01, ADM-01, TCH-01, FAM-01, TR-04, HIST-01 | Pending | Responsive, accessible, localized experience across changed surfaces |
| PERF-01 | P2 | SUP-01, ADM-01, TCH-01, FAM-01, TR-04, HIST-01 | Pending | Evidence-based query/worker efficiency improvements |
| FINAL-01 | P0 | All implementation tasks | Pending owner test authorization | Targeted and full authorized verification; documentation handoff |

SUP-01 was transferred and is accepted with browser verification pending; its Arabic E2E accessible name now matches the current locale. The prior Free Trial identity blocker is superseded for persisted Student profiles: use their own paid/trial history, not account matching. Public Application identity conflicts remain review-only and must never be inferred from phone/email. The trial schema and core lifecycle exist, but required Admin actions and legacy-Student eligibility remain incomplete. Keep Data Integrity and broader dashboard improvements deferred until Free Trial is verified.

## Task Details

### BASE-01: Verify committed overtime removal and Supervisor Zoom alerts

**Files to inspect / tests to add:**
- `webapp/app/[locale]/supervisor/page.tsx`
- `webapp/app/[locale]/admin/sessions/page.tsx`
- `webapp/app/[locale]/admin/sessions/session-management-panel.tsx`
- `webapp/app/[locale]/teacher/sessions/[id]/report/report-form.tsx`
- `webapp/app/api/sessions/[id]/students/[studentId]/report/route.ts`
- `webapp/lib/validation/financial.ts`
- `webapp/prisma/schema.prisma`
- Create focused tests under `webapp/tests/` and one role-scoped E2E case under `webapp/e2e/`.

**Acceptance:** no active teacher overtime claim UI/API or new overtime payout path remains; legacy schema/history stays intact; Supervisor sees upcoming scheduled sessions whose link is missing/invalid and can open the same academy-scoped session editor; Arabic/English strings match; Supervisor data remains finance-free.

**Test-first checks:** Add tests for route/surface absence and no extra-time write, valid vs missing/invalid Zoom URL, the next-24-hour boundary, direct link/session filtering and Supervisor non-financial response. Run authorized focused tests; browser checks use only isolated non-production infrastructure. Do not remove historical ledger entries or schema columns.

### TR-01: Specify Free Trial and preserve the Data Integrity follow-up

**Files:** `docs/superpowers/specs/2026-11-30-free-trial-design.md`, `docs/superpowers/plans/2026-11-30-free-trial-implementation.md`, `docs/superpowers/specs/2026-11-30-data-integrity-design.md`, `docs/superpowers/plans/2026-11-30-data-integrity-preliminary-plan.md`, `docs/context/DECISIONS.md`.

**Acceptance:** rules, policy boundaries, selected data-flow approach, migration safety, focused tests and unresolved technical choices are recorded. The Data Integrity implementation remains documentation-only until Free Trial verification and separate authorization.

**Status:** specification and plan complete. The historical identity blocker is superseded for persisted Student profiles by the 2026-12-01 existing-Student eligibility directive. Public duplicate-Application linking remains verified-identity/authorized-review only.

### SUP-01: Complete Supervisor Daily Operations

**Files:** `webapp/app/[locale]/supervisor/page.tsx`, `webapp/lib/dashboard/admin-overview.ts`, `webapp/lib/reports/teacher-flag-counts.ts`, `webapp/app/[locale]/admin/sessions/page.tsx`, `webapp/app/[locale]/admin/sessions/session-management-panel.tsx`, `webapp/app/[locale]/supervisor/reports/`, `webapp/app/[locale]/supervisor/session-requests/`, `webapp/messages/ar.json`, `webapp/messages/en.json`.

**Current coverage:** the existing page already shows missing/invalid Zoom alerts, late-report/monthly-report alerts and counts `SessionRequest` records. `SessionChangeRequest` is a distinct rescheduling flow; the deferred requirement is not met by the current `SessionRequest` count/link.

**Acceptance:** add a pending `SessionChangeRequest` count and direct link to its existing resolution surface; preserve current missing-link and overdue-report items; retain operational-only data and academy boundaries. Do not change the existing request workflow.

**Test-first checks:** test pending and non-pending `SessionChangeRequest` rows separately from `SessionRequest`, direct resolution link, overdue-report actions, missing-link alert boundary, empty states, Supervisor-only access, absence of money-shaped fields, ar/en key parity and a mobile E2E path. Reuse existing query helpers before adding new ones.

### TR-02: Implement trial booking through existing scheduling

**Files:** `webapp/app/api/sessions/route.ts`, `webapp/app/api/sessions/recurrences/route.ts` only if approved scope needs recurrence, `webapp/lib/scheduling/checks.ts`, `webapp/lib/credits/reservation.ts`, `webapp/app/[locale]/admin/sessions/`, and only the owner-approved additions to `webapp/prisma/schema.prisma` / migration.

**Acceptance:** implement the entitlement/request/session association defined in the Free Trial spec; reuse participant/teacher assignment, academy scoping, session conflict checks and reservation locking. Preserve current paid-session behavior; a trial has no paid reservation.

**Test-first checks:** add tests for permitted/denied roles and eligibility, duplicate/concurrent requests, time/assignment conflicts, group/private constraints, reservation effects and rollback. Assert existing paid-session behavior remains unchanged.

**Current source state:** request and scheduling backend exist; eligibility for existing profiles and the authenticated no-entitlement request path remain incomplete. See Free Trial Tasks 7 and 9.

**Migration safety:** only additive trial tables/constraints are permitted; validate against the isolated local database. Never reset, bulk-backfill, or modify production data.

### TR-03: Implement trial completion and attendance

**Files:** `webapp/app/api/sessions/[id]/students/[studentId]/report/route.ts`, `webapp/app/api/reports/[id]/review/route.ts`, `webapp/lib/reports/settlement-seam.ts`, `webapp/lib/attendance/`, and corresponding teacher/Admin/Supervisor screens.

**Acceptance:** reuse per-student report and explicit attendance rules where the approved trial policy permits; distinguish attended, absent, cancelled and incomplete outcomes only as decided; never infer attendance from Zoom; preserve report approval and atomic ledger semantics. A group student's outcome must not alter another student's attendance.

**Test-first checks:** test report timing/assignment, duplicate submission, rejection/resubmission, Admin/Supervisor review boundary, per-student group outcome, no-show/cancel behavior, settlement success/rollback and no duplicate ledger entries, using the exact trial financial policy from TR-01.

**Current source state:** report settlement, trial completion and explicit no-show disposition are implemented in the current branch; fresh regression and database-backed verification remain required.

### TR-04: Implement Admin trial management and conversion tracking

**Files:** `webapp/app/[locale]/admin/students/`, `webapp/app/[locale]/admin/profiles-panel.tsx`, `webapp/app/api/admin/profiles/`, `webapp/app/api/admin/enrollments/route.ts`, `webapp/app/api/invoices/`, and the approved trial domain helpers.

**Acceptance:** authorized staff can find the trial state, completion/attendance evidence and conversion state; conversion uses existing enrollment/billing paths as decided in TR-01; replay and concurrent actions cannot create duplicate conversion, invoice or credit. Do not introduce a second authentication/provisioning system.

**Test-first checks:** test the role/academy matrix, valid and invalid conversion transitions, repeated/concurrent conversion, no unpaid/duplicate credit effects and family visibility/finance restrictions.

**Current source state:** confirmed-payment conversion backend exists. The Admin trial list is currently read-only and lacks the required management controls and Student-management Grant Free Trial action; Tasks 8–9 close this gap.

### ADM-01: Improve the Admin Academy Dashboard

**Files:** `webapp/app/[locale]/admin/page.tsx`, `webapp/lib/dashboard/admin-overview.ts`, `webapp/lib/finance/`, `webapp/lib/notifications/`, relevant Admin invoice/payroll pages and both locale message files.

**Current coverage:** the Admin home already shows PENDING invoices and PAST_DUE renewals; it does not define invoice overdue dates. Review existing payroll and WhatsApp pages before adding duplicate summaries.

**Acceptance:** surface actionable recorded WhatsApp delivery failures and teacher earnings ready for payout; each item links to its existing resolution surface. Add overdue-invoice and near-credit alerts only after the owner defines their rules. Admin-only money data remains server-authorized.

**Test-first checks:** test recorded failed/sent notification states, payout-readiness boundary, empty/error state, actionable URLs, academy scope, Admin-only money selection and ar/en parity. Add threshold tests only after the owner defines overdue and low-credit rules.

### TCH-01: Improve the Teacher My Day experience

**Files:** `webapp/app/[locale]/teacher/page.tsx`, `webapp/lib/dashboard/teacher-overview.ts`, `webapp/app/[locale]/teacher/sessions/[id]/report/`, `webapp/app/api/sessions/[id]/change-request/route.ts`, `webapp/app/api/sessions/[id]/session-request/route.ts`, payroll read helpers and both locale message files.

**Acceptance:** show next class, student, subject, viewer-local time, Zoom action and latest approved homework; list reports awaiting submission/revision with reason and direct link; show own per-class earning states using existing ledger semantics; allow relevant rescheduling/technical requests and show their recorded status/response. No new incentive or overtime compensation.

**Open gate:** decide where report drafts are persisted, their retention and privacy behavior before implementing auto-save/recovery. Never silently persist report text in an unapproved browser/server store.

**Test-first checks:** test timezone rendering, report status/reason links, network interruption/draft recovery per approved policy, teacher ownership, student data isolation, earnings aggregation and request status. Add RTL/LTR and mobile browser coverage.

### FAM-01: Improve Student and Guardian next steps

**Files:** `webapp/app/[locale]/student/page.tsx`, `webapp/app/[locale]/guardian/page.tsx`, `webapp/lib/dashboard/student-overview.ts`, existing report/credit query helpers and both locale message files.

**Acceptance:** present next class, relevant homework and remaining lesson credits together; Guardian data is selected per child and switching children does not leak another child's records. Preserve the existing student-with-guardian finance wall and report visibility rules.

**Test-first checks:** test zero/one/multiple children, no next class/homework, student-with-guardian finance denial, adult-student permissions, child isolation, viewer timezone and mobile RTL/LTR.

### HIST-01: Add role-safe session history

**Files:** `webapp/app/[locale]/admin/sessions/[id]/page.tsx`, `webapp/lib/sessions/click-timeline.ts`, existing session link audit/report review/notification query helpers and Prisma models.

**Acceptance:** show recorded schedule-time and Zoom-link changes, report-review events and WhatsApp delivery status from existing records; keep Supervisor data operational-only; never expose raw Zoom links or unrelated student details. Document unrecorded history as unavailable. Any new audit persistence is a separate additive-migration approval gate.

**Test-first checks:** test actor/time/order for recorded events, missing-event state, academy and role isolation, Supervisor no-money result, and absence of raw link content.

### UX-01: Apply responsive, accessibility and localization requirements

**Files:** changed role pages/components, `webapp/app/_components/dashboard-shell.tsx`, `webapp/app/_components/ui/`, `webapp/app/globals.css`, `webapp/messages/ar.json`, `webapp/messages/en.json`, `webapp/e2e/dashboards.visual.ts`.

**Acceptance:** existing design tokens and components are reused; changed pages support Arabic RTL and English LTR, mobile and desktop widths, keyboard navigation, visible focus, semantic headings/labels, accessible loading/empty/error states and adequate contrast. No new dependency without approval.

**Test-first checks:** run locale-key parity tests, Playwright screenshots/flows at mobile and desktop sizes, and axe checks with the existing `@axe-core/playwright` package. Review keyboard and screen-reader behavior; automated checks do not replace manual review.

### PERF-01: Measure and improve performance/operational efficiency

**Files:** changed dashboard query helpers under `webapp/lib/dashboard/`, worker code only if evidence shows the change is needed, and the existing performance documentation/scripts.

**Acceptance:** capture a baseline for the changed routes and their database/query/worker behavior; optimize demonstrated bottlenecks using existing batching, parallel query and indexing patterns. State measured before/after results. No arbitrary performance threshold or new dependency is introduced.

**Test-first checks:** add a regression check for any corrected N+1, unbounded query, duplicate worker action or unnecessary request. Run focused tests and the existing performance procedure after authorization.

### FINAL-01: Verify, review and hand off

**Files:** implementation diffs, `docs/context/CURRENT_STATE.md`, the relevant phase specifications and `docs/specs/PROGRESS.md`.

**Acceptance:** authorized targeted tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, relevant Playwright/axe checks and manual ar/en mobile/desktop review pass; inspect the final diff and confirm no forbidden migration, production mutation, secret, deployment or push. Report actual results and remaining risks.

**Commands (from `webapp/`, only after owner authorizes):**

```powershell
npm test -- tests/<focused-file>.test.ts
npm run typecheck
npm run lint
npm run build
npx playwright test e2e/<focused-spec>.spec.ts
```

Run only checks that apply to the slice first; expand to the full required set at the approved verification gate. Never claim a test passed unless its command was actually run.

## Implementation Sequence

1. Finish documentation tasks (`TR-01`) — complete.
2. Resolve the isolated Playwright test environment and verify SUP-01/Zoom/overtime (`E2E-01`, `BASE-01`); do not use `.env` Supabase.
3. Implement the trial backend in test-first slices: entitlement/provisioning, booking/scheduling (`TR-02`), report/attendance/cancellation/no-show (`TR-03`), confirmed-payment conversion (`TR-04`).
4. Deliver Admin/Supervisor management, Teacher report context, and Student/Guardian booking/status surfaces through these trial tasks.
5. Integrate supported WhatsApp notifications, Arabic/English localization, RTL/LTR, responsive/accessibility checks and role-based Playwright coverage.
6. Continue the approved Admin (`ADM-01`), Teacher (`TCH-01`), Student/Guardian (`FAM-01`), history (`HIST-01`), UX (`UX-01`) and performance (`PERF-01`) improvements after the trial vertical slice.
7. Verify, review and update Shared Context/Superpowers evidence (`FINAL-01`).

## Migration and operational safety

- Trial schema changes are specified as additive records and constraints in the Free Trial plan.
- Apply/generate migration only against the isolated local test database; inspect SQL for backward compatibility, constraints/indexes and absence of destructive statements.
- Do not apply migrations in production, alter production data, reset a shared database or backfill existing Student records.
- Any test database must be isolated from production and from the owner's seed data.
- Do not send live WhatsApp/Paymob activity or deploy as part of this plan.

## Unresolved Decisions

1. Playwright global setup/teardown are absent; historical setup inherits ambient `DATABASE_URL`, writes to the seed academy and depends on a missing helper, so it cannot be restored unchanged.
2. No local PostgreSQL server/client, Docker, WSL distro or POSIX `sh` is installed; browser/database tests remain blocked until isolated Windows-compatible infrastructure is safely provisioned.
3. Verify current worker support before deciding which trial WhatsApp notifications can reuse existing templates; no new notification infrastructure is approved.
4. Admin low-credit warning threshold is two or fewer remaining paid credits; invoice overdue requires an existing approved due-date rule.
5. Teacher draft retention/privacy, session-history audit gaps and numeric performance targets remain broader follow-up decisions.

Do not treat these infrastructure or broader-scope items as trial product-policy blockers, and do not invent the unresolved broader rules.
