# Default Teacher Hourly Rate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep approved report settlement atomic while applying the session-time custom rate or academy default and surfacing safe Admin configuration.

**Architecture:** Add append-only academy default-rate rows and teacher policy events, then snapshot source and source-row ID on each payroll credit. Reuse the current report approval transaction, Prisma, role-checked Route Handlers, payroll page/components and next-intl. Admin teacher creation and pending-teacher approval may omit a custom rate; these teachers use the academy default policy.

**Tech Stack:** Next.js 16.4.3 App Router, React, TypeScript, Prisma 7.10.1, PostgreSQL, Zod, Jest/Testing Library, Playwright, next-intl.

**Spec:** `docs/specs/default-teacher-hourly-rate.md`

## Global Constraints

- Approval is mandatory and approval plus settlement remains in one database transaction.
- Resolve effective policy at session scheduled start; custom overrides academy default.
- Rates are integer minor units in storage and major units in UI (EGP 100.00 = 10000).
- No zero/invented rate; a missing applicable rate fails and leaves the submitted report retryable.
- Preserve existing rate rows, approved earnings, payouts, approval rules, idempotency, and unique per-session credit.
- Admin-only monetary data/settings; Supervisors receive a non-financial intervention message.
- Additive/backward-compatible migration only; no production DB access, migration, push or deployment.
- Arabic RTL and English LTR; preserve incumbent components/tokens; no new dependencies.

## Review Focus

1. A teacher policy switch can uncover an old custom rate: test that a later `ACADEMY_DEFAULT` event beats every earlier custom rate and a still-later `CUSTOM` event selects only its referenced rate (Task 2).
2. A session at the exact effective timestamp can resolve a different rate than one just before it: test inclusive `effectiveFrom` boundaries (Task 2).
3. Default credits could be mistaken for custom or become orphaned: test source/reference consistency for both ledger branches and validate migration constraints (Task 1/2).
4. Decimal UI parsing can round or scale EGP incorrectly: test exact `100` → `10000`, `100.25` → `10025`, malformed precision and displayed major units (Task 3).
5. A rate configuration error could expose amounts to a Supervisor or strand a report: test localized role-specific error output and a failed-then-retry settlement sequence (Task 5/6).

---

## File Map

| File | Responsibility |
|---|---|
| `webapp/prisma/schema.prisma` | Add default-rate and policy-event models, source enum, and ledger snapshot relation |
| `webapp/prisma/migrations/20261130171500_default_teacher_hourly_rate/migration.sql` | Create append-only effective-date records, backfill custom policy events, and add source-aware ledger metadata/constraints |
| `webapp/lib/payroll/rates.ts` | Resolve custom/default source at a session timestamp and create rate/policy rows inside caller transactions |
| `webapp/lib/payroll/currency.ts` | Exact major-to-minor conversion for supported two-decimal currencies |
| `webapp/app/api/admin/teacher-rates/route.ts` | Admin-scoped custom rate writes with a matching policy event |
| `webapp/app/api/admin/teacher-rates/default/route.ts` | Admin-scoped academy default rate history writes |
| `webapp/app/api/admin/teacher-rates/policy/route.ts` | Admin-scoped return-to-default policy events |
| `webapp/app/api/admin/profiles/route.ts` | Record policy history when Admin creates a teacher with an initial custom rate |
| `webapp/app/api/admin/teachers/[id]/approve/route.ts` | Record policy history when Admin approves a pending teacher |
| `webapp/lib/reports/settlement-seam.ts` | Persist chosen source, source-row reference, rate snapshot, and amount in existing transaction |
| `webapp/lib/payroll/manual-entry.ts` | Resolve current custom/default currency before manual payroll entry |
| `webapp/app/[locale]/admin/page.tsx` | Admin-only missing-default warning with settings link |
| `webapp/app/[locale]/admin/payroll/page.tsx` | Load default/custom/policy history and current source for each teacher |
| `webapp/app/_components/payroll/admin-payroll-panel.tsx` | Localized major-unit forms, confirmation, rate source/current state, history, return-to-default action |
| `webapp/app/_components/reports-queue/reports-queue-panel.tsx` | Localized actionable Admin error and non-financial Supervisor intervention message |
| `webapp/messages/{en,ar}.json` | Matching payroll, dashboard warning, and report-error strings |
| `webapp/tests/payroll-rate-resolution.test.ts` | Effective date, fallback, override and return-to-default behavior |
| `webapp/tests/payroll-currency.test.ts` | Exact decimal conversion and invalid precision |
| `webapp/tests/admin-teacher-rate-routes.test.ts` | Admin authorization, academy scope, uniqueness and safe response shape |
| `webapp/tests/reports-approval-rate.test.ts` | Atomic failure/retry, approval gate, and exactly-once credit |
| `webapp/tests/admin-payroll-panel.test.tsx` | Major-unit labels/conversion, history/source display and confirmation |
| `webapp/tests/reports-queue-panel.test.tsx` | Localized role-specific `NO_TEACHER_RATE` handling |

## Task 1: Add Backward-Compatible Rate History Schema

**Files:** `webapp/prisma/schema.prisma`; create migration at `webapp/prisma/migrations/20261130171500_default_teacher_hourly_rate/migration.sql`; tests in `webapp/tests/payroll-rate-resolution.test.ts`.

**Interfaces:**
- Produce `AcademyTeacherRate` with academy, positive `hourlyRateMinor`, currency, `effectiveFrom`, actor and timestamp; unique `(academyId, effectiveFrom)`.
- Produce `TeacherRatePolicyEvent` with academy, teacher, effective start, `CUSTOM | ACADEMY_DEFAULT`, nullable `teacherRateId`, actor and timestamp; unique `(teacherId, effectiveFrom)` and a database CHECK requiring a rate reference exactly for `CUSTOM`.
- Produce `PayrollLedger.rateSource: TeacherRateSource` (`TEACHER_CUSTOM | ACADEMY_DEFAULT`) and nullable `academyDefaultTeacherRateId`; keep `teacherRateId` for existing/custom credits.
- Migration backfills a custom policy event for every existing `teacher_rates` row. Existing ledger rows get `TEACHER_CUSTOM` by default; no amount, payout, or rate rows are updated/deleted.

- [x] **Step 1: Write a migration/schema contract test** asserting the migration creates the two additive tables, source fields and constraints; includes a custom-event backfill; does not update/delete payroll amounts or delete rates.
- [x] **Step 2: Run the focused contract test** and verify it fails before the migration exists.
- [x] **Step 3: Add the Prisma enums/models/relations and migration**. Replace only the session-credit traceability CHECK with a source-aware equivalent; retain unique session-credit index, append-only trigger and all existing rows/constraints.
- [x] **Step 4: Validate schema and generated client** with localhost-only `DATABASE_URL`: `npx prisma validate` and `npx prisma generate`; no migration is applied to any database.
- [x] **Step 5: Run the contract test and `git diff --check`**; verify existing fields and the partial unique credit index remain in the schema/migration history.

## Task 2: Resolve Effective Rates and Snapshot Settlement Source

**Files:** `webapp/lib/payroll/rates.ts`, `webapp/lib/reports/settlement-seam.ts`, `webapp/lib/payroll/manual-entry.ts`; tests `webapp/tests/payroll-rate-resolution.test.ts`, `webapp/tests/reports-approval-rate.test.ts`.

**Interfaces:**
- `getRateForSession(tx: Prisma.TransactionClient, academyId: string, teacherId: string, scheduledStart: Date): Promise<EffectiveTeacherRate>`.
- `EffectiveTeacherRate` returns `id`, `hourlyRateMinor`, `currency`, `source: "TEACHER_CUSTOM" | "ACADEMY_DEFAULT"`, `teacherRateId: string | null`, and `academyDefaultTeacherRateId: string | null`.
- `createCustomTeacherRate(tx: Prisma.TransactionClient, input: { academyId: string; teacherId: string; hourlyRateMinor: number; currency: "EGP" | "USD"; effectiveFrom: Date; createdById: string })` creates a `TeacherRate` plus same-time `CUSTOM` policy event atomically within the caller's transaction.
- `getCurrentRateForTeacher(tx, academyId, teacherId, at)` reuses the same resolver for manual entry currency checks.

- [x] **Step 1: Write failing resolver tests** for: custom-over-default; default fallback; default event suppressing an older custom; later custom reactivating only its new rate; exact inclusive boundary; no default → `NO_TEACHER_RATE`; and academy-scoped lookups.
- [x] **Step 2: Run the focused tests** and confirm the current custom-only resolver fails fallback/return-to-default cases.
- [x] **Step 3: Implement event-based rate resolution**: select latest policy event at/before session time; `CUSTOM` uses its referenced rate, `ACADEMY_DEFAULT` uses latest academy default at/before the same time. Migration-backfilled events make legacy custom rows participate unchanged. No applicable result throws `SettlementError("NO_TEACHER_RATE", ..., 409)`.
- [x] **Step 4: Update settlement to persist source and the selected source-row ID** while retaining the existing transaction, amount formula, `skipDuplicates`, report claim and unique per-session ledger index.
- [x] **Step 5: Update manual payroll currency resolution** to use `getCurrentRateForTeacher` so default-covered teachers can record adjustments/payouts without weakening currency checks.
- [x] **Step 6: Run focused resolver and settlement tests**; assert missing rate rolls back approval/attendance/deduction/credit/settlement markers and an applicable retry credits exactly once.

## Task 3: Normalize Custom Rate APIs and Currency Units

**Files:** create `webapp/lib/payroll/currency.ts`; modify `webapp/app/api/admin/teacher-rates/route.ts`, `webapp/app/api/admin/profiles/route.ts`, `webapp/app/api/admin/teachers/[id]/approve/route.ts`, `webapp/app/_components/admin/profiles-panel.tsx` if path differs use actual `webapp/app/[locale]/admin/profiles-panel.tsx`, `webapp/app/_components/payroll/admin-payroll-panel.tsx`; tests `webapp/tests/payroll-currency.test.ts`, `webapp/tests/admin-teacher-rate-routes.test.ts`.

**Interfaces:**
- `parseMajorAmountToMinor(value: string): number | null` accepts a positive decimal with at most two fractional digits, returns integer minor units, and never uses floating-point rounding.
- Custom-rate API keeps accepting validated integer `hourlyRateMinor`; the UI is responsible for converting major units before sending.

- [x] **Step 1: Write failing currency tests**: `"100"`→`10000`, `"100.25"`→`10025`, `"0.01"`→`1`; reject empty, zero, negative, non-numeric and more than two fractional digits.
- [x] **Step 2: Run the focused currency test** and verify the helper is missing.
- [x] **Step 3: Implement exact decimal parsing** for EGP/USD supported precision and cover it in the component forms; change rate labels/input to human-readable major currency, use `step="0.01"`, and format stored minor units through `formatMoney`.
- [x] **Step 4: Route all custom-rate creation paths through `createCustomTeacherRate`** including profile create and pending-teacher approval; keep these existing user/teacher transactions atomic. Custom rate may be omitted to use the academy default.
- [x] **Step 5: Test API authorization, cross-academy rejection, duplicate effective instant, custom event creation, EGP conversion and regression behavior** using mocked Prisma only.

## Task 4: Add Academy Default and Return-to-Default APIs

**Files:** create `webapp/app/api/admin/teacher-rates/default/route.ts`, `webapp/app/api/admin/teacher-rates/policy/route.ts`; modify `webapp/lib/validation/financial.ts`; tests `webapp/tests/admin-teacher-rate-routes.test.ts`.

**Interfaces:**
- Default POST input: `{ hourlyRateMinor: number; currency: "EGP" | "USD"; effectiveFrom: ISODateTime }`; Admin scope only; append a row, never update.
- Return-default POST input: `{ teacherId: uuid; effectiveFrom: ISODateTime }`; Admin scope only; append `ACADEMY_DEFAULT` policy event, never update/delete custom rates.

- [x] **Step 1: Write failing tests** for Admin-only access, same-origin check, academy-scoped teacher, positive amount/currency/date validation, duplicate conflict, and append-only default/return events.
- [x] **Step 2: Run tests** and confirm the routes/schema do not exist.
- [x] **Step 3: Add strict Zod schemas and route handlers** using `requireApiRoles(["ADMIN"])`, `requireSameOrigin`, scoped lookups, transactions and explicit 409 conflict responses on unique races.
- [x] **Step 4: Run the focused route tests** and verify Supervisor receives no settings data and cannot mutate rates.

## Task 5: Build Localized Admin Rate Management and Dashboard Warning

**Files:** `webapp/app/[locale]/admin/page.tsx`, `webapp/app/[locale]/admin/payroll/page.tsx`, `webapp/app/_components/payroll/admin-payroll-panel.tsx`, `webapp/messages/en.json`, `webapp/messages/ar.json`; tests `webapp/tests/admin-payroll-panel.test.tsx`.

**Interfaces:**
- `AdminPayrollPanel` receives academy default-rate history, teacher custom-rate history/policy events, teacher list, current effective rate+source for each teacher, and the Admin's time zone.
- Settings section anchor: `id="teacher-rate-settings"`; warning/error links target `/admin/payroll#teacher-rate-settings`.

- [x] **Step 1: Write failing component tests** for absent default warning, major-unit display, default/custom source labels, rate histories, return-to-default effective date and confirmation-before-save.
- [x] **Step 2: Run tests** and confirm the new settings/history UI is absent.
- [x] **Step 3: Implement Admin default rate form/history** with currency and explicit effective date, localized confirmation, clear note that backdating affects only unapproved/unpaid sessions, and no UI/API for recalculating posted earnings.
- [x] **Step 4: Implement custom-rate history and current source per teacher**, plus a confirmed “return to Academy Default” action with explicit effective date. Keep the forms responsive and use existing token classes.
- [x] **Step 5: Add prominent Admin dashboard warning** when no default is effective now; include direct settings link. Do not send rate values to Supervisor routes.
- [x] **Step 6: Add matching English/Arabic labels, warning and confirmation strings**; run locale JSON/key-parity checks and focused component tests.

## Task 6: Localize Missing-Rate Approval Recovery

**Files:** `webapp/lib/payroll/rates.ts`, `webapp/app/_components/reports-queue/reports-queue-panel.tsx`, `webapp/app/_components/reports-queue/reports-queue-page.tsx`, `webapp/messages/en.json`, `webapp/messages/ar.json`; tests `webapp/tests/reports-approval-rate.test.ts`, `webapp/tests/reports-queue-panel.test.tsx`.

**Interfaces:**
- Approval API continues returning `NO_TEACHER_RATE` (409); the client maps the code to localized guidance instead of showing the English exception text.
- Admin message explains the report cannot be approved because the academy lacks an applicable rate and links to the settings anchor.
- Supervisor message asks for Admin intervention without amounts, rate/source, or settings access.

- [x] **Step 1: Write failing UI/API tests** for Admin actionable link, Supervisor non-financial copy/no link, retryable `SUBMITTED` report following rollback, and no earnings before approval.
- [x] **Step 2: Run focused tests** and confirm they fail against raw server error display.
- [x] **Step 3: Render the localized role-specific error and Admin-only link**; preserve the report in queue and leave approval action available after the Admin configures a rate.
- [x] **Step 4: Run role/error regression tests** and inspect returned Supervisor data for money fields.

## Task 7: Verify Migration, Regression Suite, UI and Handoff

**Files:** update `docs/context/BUSINESS_RULES.md`, `DECISIONS.md`, `CURRENT_STATE.md`, `HANDOFF.md`, `docs/specs/PROGRESS.md`, and the existing master implementation plan; update this plan's checkboxes with actual evidence.

- [x] **Step 1: Validate Prisma schema/client and migration SQL statically** with localhost-only environment; if an isolated PostgreSQL is available, apply only to that database and test existing-row preservation. Never run `migrate deploy` or use `.env`. Static validation passed; isolated PostgreSQL is unavailable, so migration execution/data preservation remain pending.
- [x] **Step 2: Run focused Jest** for rate resolution, conversion, APIs, report settlement and UI; run the full Jest suite with a safe localhost-only dummy `DATABASE_URL`. Focused: 9 suites/41 tests; full: 24 suites/129 tests.
- [x] **Step 3: Run TypeScript, targeted ESLint, locale-key parity, production build and `git diff --check`.** All passed; parity passed for payroll, adminDash, reportsQueue and management.
- [x] **Step 4: Run Playwright only after confirming its setup cannot load `.env` or access remote/production DB.** Browser verification was not run: configured support is incomplete and no isolated PostgreSQL is available; `.env` targets remote Supabase and was not used.
- [x] **Step 5: Request and resolve a code review** of the complete change; inspect final diff to ensure auth hotfix, SUP-01, Free Trial/Data Integrity documents and other unrelated dirty work remain untouched. Review found pending-earnings overcount and missing approval currency selection; both are fixed and follow-up review found no remaining material issue.
- [x] **Step 6: Update Shared Context and progress with active branch/state, changed files, migration requirements, actual check outcomes, Playwright/DB blockers and required first Admin setup step.**

## Implementation Sequence and Safety

Task 1 precedes Tasks 2–4 because generated Prisma types and relations are prerequisites. Task 3 and Task 4 can follow independently once Task 2 interfaces exist; Task 5 follows both APIs; Task 6 follows the unchanged transaction behavior and settings anchor. Task 7 depends on all prior tasks.

The migration is backward-compatible: it adds tables/fields/indexes/FKs, backfills source events from existing custom rate rows, and broadens the credit traceability rule only to permit a properly referenced academy-default credit. No existing payroll amount, payout, custom rate or approval status is rewritten. No local or production migration is applied unless an isolated PostgreSQL test database is positively verified; production migration/deployment remains unapproved.

## Remaining Decisions

- No product-policy decision remains open. Initial academy rate amount and effective date are intentionally Admin-configured; never seed a compensation amount.
- Local PostgreSQL/Playwright readiness must be rechecked. The current `.env` is remote Supabase and cannot be used; if no isolated DB/browser setup exists, report those E2E/integration checks as pending.
