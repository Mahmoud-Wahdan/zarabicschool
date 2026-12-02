# Free Trial Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task in the owner-authorized original checkout. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an auditable, role-safe free-trial workflow that uses the existing session/report/payment architecture without paid-credit deductions or automatic billing.

**Architecture:** Reuse the existing trial entitlement, request and session records linked to the normal per-student SessionStudent. Preserve existing scheduling, report, attendance and payroll seams. Complete eligibility for both existing and new Student profiles and connect role-safe grant, transition, cancellation and conversion actions through transaction-scoped helpers, APIs and normal application navigation.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Prisma 7/PostgreSQL, Zod, Jest, React Testing Library, Playwright, next-intl.

**Spec:** `docs/superpowers/specs/2026-11-30-free-trial-design.md`

## Identity-resolution update (owner directive, 2026-12-01)

- Public applicants may submit a trial request without creating or activating a paid Student account.
- Existing accounts are never duplicated.
- A public Application is never automatically linked to an existing Student or Guardian. Linking requires verified identity or explicit authorized staff review.
- Existing Guardians may request trials for new children, but public submission must not overwrite existing user names, phone numbers, emails or other profile data.
- Duplicate active trial requests for the same Student are forbidden by application checks and database constraints.
- Conflicting phone and email identities are retained as review signals and routed to staff; they are not used to infer a match or merge accounts.
- Academy isolation, role authorization and minimum necessary data/privacy remain mandatory.

The public Application identity-link field is therefore not a pre-approval requirement. Staff may create or provision a new paid Student only through the existing approved account flow after an identity decision is recorded. Public trial requests remain separate from paid account creation.

## Global Constraints

- "No OTP implementation."
- "No authentication redesign."
- "No new teacher incentives."
- "No overtime compensation."
- "No destructive database migrations."
- "No production data modifications."
- "No production deployment."
- "No remote push without approval."
- Reuse existing architecture and components; do not add dependencies.
- A trial never deducts paid credit or creates an invoice/subscription.
- Require a Student or authorized Guardian request; Admin/Supervisor choose teacher, duration, final time and Zoom.
- Admin-authorized additional opportunities require a recorded reason.
- Teacher report is evidence; Admin/Supervisor explicitly approve; never infer attendance from Zoom.
- Conversion is recorded only after the authoritative first subscription payment is confirmed.
- Preserve attendance, trial decisions and session history; never merge/delete accounts.
- Use only an isolated non-production database and inert provider doubles.
- Keep Arabic/English localization parity, Arabic RTL and English LTR; Supervisor sees no finance fields.
- Every approved user workflow must be discoverable and operable in its role UI; Admin management is actionable, Supervisor operations are finance-free, and every visible action invokes real backend functionality.
- Keep Prisma schema, generated Client, migration SQL and actual structure consistent. Never rewrite applied migrations, weaken constraints or make destructive cosmetic changes; preserve payroll FKs/indexes and `TrialEvent.eventType` mapped to `event_type`.
- Review every new migration. Do not modify production data or apply production migrations without separate authorization.
- Preserve the Academic Precision design system and existing shared UI; treat trial dashboards as Operate surfaces, not a redesign. Read Impeccable `reference/craft-floor.md` immediately before UI edits and run its detector once after UI changes.
- Preserve the Academic Precision design system and existing shared UI; treat trial dashboards as Operate surfaces, not a redesign. Read Impeccable `reference/craft-floor.md` immediately before UI edits and run its detector once after UI changes.

## Review Focus

1. A previously registered Student with no paid/trial history is eligible, while previous paid enrollment/trial history is not erased by zero credits: test the historical eligibility predicate in Task 7.
2. Two concurrent dashboard/request operations materialize at most one automatic entitlement and one active booking request: test idempotency in Tasks 2 and 7.
3. A trial Student in a mixed group session loses a paid credit or blocks a paid Student's reservation: test both sides in Task 3.
4. Supervisor invokes an Admin-only exceptional grant or receives a payroll value in a shared queue: test server denial and finance-field absence in Task 8.
5. Student/Guardian and Teacher views leak another student, expose raw Zoom URLs, or disconnect report actions: test role/relationship scope in Task 9.

---

### Task 1: Add trial records and grant the automatic opportunity

**Historical status (2026-11-30):** implementation was blocked while public-Application identity resolution was unresolved. The 2026-12-01 owner directive supersedes that blocker for persisted Student identities; it does not permit public contact-detail matching. Existing entitlement/schema/backend work is present; Task 7 closes the legacy-Student eligibility gap without modifying prior migrations.

**Files:**
- Modify: `webapp/prisma/schema.prisma`
- Create: `webapp/prisma/migrations/20261130100000_free_trial_workflow/migration.sql`
- Create: `webapp/lib/trials/grant-entitlement.ts`
- Modify: `webapp/app/api/admin/profiles/route.ts`
- Modify: `webapp/lib/provisioning.ts` (the existing Application approval transaction)
- Create: `webapp/app/api/admin/students/[studentId]/trial-entitlements/route.ts`
- Test: `webapp/tests/trial-entitlement.test.ts`
- Test: `webapp/tests/application-provisioning.test.ts` (or the existing provisioning test file)

**Interfaces:**
- Produces `grantAutomaticTrialEntitlement(tx, { academyId, studentId, actorId }): Promise<TrialEntitlement>`; return the existing automatic entitlement on replay and propagate unexpected persistence errors. The original provisioning call is for a newly created Student; Task 7 adds safe first-use handling for existing Student profiles.
- Produces `grantAdditionalTrialEntitlement(tx, { academyId, studentId, actorId, reason }): Promise<TrialEntitlement>`; Admin-only API supplies a non-empty reason, and the helper writes the entitlement and audit event atomically.
- Entitlement records distinguish automatic from Admin-authorized; automatic grant is unique per Student. Extra grant requires actor and non-empty reason.
- Use restrictive foreign keys; do not bulk-backfill existing Students or mutate existing subscriptions, invoices, ledgers or reports.

**Schema contract:**
- `TrialEntitlement`: `id`, `academyId`, `studentId`, `source` (`AUTOMATIC_NEW_STUDENT | ADMIN_AUTHORIZED`), `status` (`AVAILABLE | SCHEDULED | REVIEW_REQUIRED | COMPLETED | CLOSED`), `grantReason`, nullable `grantedById`, `createdAt`, `updatedAt`.
- `TrialBookingRequest`: `id`, `entitlementId`, `requestedByUserId`, `preferredStartAt`, `timezone`, `status` (`PENDING | APPROVED | DECLINED | CANCELLED`), nullable `reviewedById`, `decisionReason`, `createdAt`, `updatedAt`.
- `TrialSession`: `id`, `entitlementId`, unique `sessionStudentId`, `status` (`SCHEDULED | CANCELLED | REVIEW_REQUIRED | COMPLETED`), `createdAt`, `cancelledAt`, `completedAt`.
- `TrialEvent`: `id`, `entitlementId`, nullable `actorUserId`, `eventType` (`ENTITLEMENT_GRANTED | BOOKING_REQUESTED | BOOKING_APPROVED | BOOKING_DECLINED | SESSION_SCHEDULED | SESSION_RESCHEDULED | SESSION_CANCELLED | REPORT_APPROVED | NO_SHOW_CLOSED | ADDITIONAL_OPPORTUNITY_GRANTED | CONVERSION_CONFIRMED`), nullable `bookingRequestId`, nullable `trialSessionId`, nullable `invoiceId`, nullable `reason`, `createdAt`. Do not store free-form payloads, PII or Zoom URLs.
- `TrialConversion`: `id`, `academyId`, unique `studentId`, unique `invoiceId`, `confirmedAt`, `createdAt`.
- All relations use `onDelete: Restrict`. Add indexes for academy/status queues, Student history, request status and event history. Add SQL partial unique indexes: one automatic entitlement per Student (`source = AUTOMATIC_NEW_STUDENT`), one pending request per entitlement, and one scheduled TrialSession per entitlement. `TrialSession.sessionStudentId` and TrialConversion Student/invoice uniqueness are ordinary unique constraints.
- `SessionStudent` gets an optional one-to-one `trialSession` relation. `trialSession` remains the only source used by settlement to identify a trial; never accept a client-only bypass flag.
- `grantAutomaticTrialEntitlement` returns the existing automatic entitlement on replay; newly created Student profiles grant within the same transaction. Existing profiles are handled only by Task 7's authoritative eligibility check and idempotent first-use materialization; no bulk backfill is performed.

- [ ] **Step 1: Write failing tests** for one automatic grant on new Student provisioning, replay/concurrent grant idempotency, and no paid record writes. Existing-profile eligibility is covered by Task 7, superseding the earlier plan's blanket exclusion.
- [ ] **Step 2: Run focused unit tests** with the existing Prisma transaction mocked and both `DATABASE_URL` and `TEST_ALLOWED_DB_HOST` restricted to `127.0.0.1`; verify failures are behavioral, not connectivity. Add database-backed race coverage when the isolated PostgreSQL blocker is resolved.
- [ ] **Step 3: Add the additive Prisma models/enums and migration** for entitlements, booking requests, trial-session occurrences, events and conversion records, including uniqueness/index constraints from the spec. Verify generated SQL contains no DROP, destructive rewrite or backfill.
- [ ] **Step 4: Implement the grant helper** and call it in the existing Student profile creation and approved Student Application provisioning transaction. Existing paid-credit and account creation behavior remains unchanged.
- [ ] **Step 5: Generate Prisma and verify** `npx prisma validate`, `npm run db:generate`, and the focused unit test. Record database-backed race/migration checks as pending until an isolated local PostgreSQL service is available; never apply to production.

### Task 2: Add authenticated request and operator booking

**Files:**
- Create: `webapp/app/api/trials/route.ts`
- Create: `webapp/app/api/admin/trials/route.ts`
- Create: `webapp/app/api/admin/trial-requests/[requestId]/review/route.ts`
- Create: `webapp/app/api/admin/trial-requests/[requestId]/schedule/route.ts`
- Create: `webapp/lib/trials/requests.ts`
- Modify: `webapp/lib/validation/management.ts`
- Modify: `webapp/app/api/sessions/route.ts` only through a server-verified trial-specific path/helper
- Test: `webapp/tests/trial-booking.test.ts`

**Interfaces:**
- `POST /api/trials` input is `{ studentId: string, preferredStartAt: string, timezone: string }`; Student may name only self, Guardian only a linked child. It creates a `TrialBookingRequest` in `PENDING`.
- `GET /api/trials` returns only the current Student's or Guardian's linked Students' entitlements/requests/sessions; `GET /api/admin/trials` returns an academy-scoped Admin/Supervisor queue with no finance fields.
- `POST /api/admin/trial-requests/[requestId]/review` input is `{ action: "DECLINE", decisionReason?: string }`; only schedule accepts a request, and the request is marked approved atomically with session creation.
- `POST /api/admin/trial-requests/[requestId]/schedule` accepts the existing session fields `teacherId`, `subjectId`, `scheduledStart`, `scheduledEnd`, `timezone`, `zoomJoinUrl`, optional `zoomHostUrl`, and optional assignment override reason.
- `createTrialRequest(tx, { actorUserId, role, academyId, studentId, preferredStartAt, timezone }): Promise<TrialBookingRequest>` creates one pending request transactionally; a duplicate/open request returns a clear conflict.
- `createTrialSession(tx, { actorId, academyId, entitlementId, teacherId, subjectId, scheduledStart, scheduledEnd, timezone, zoomJoinUrl, zoomHostUrl?, assignmentOverrideReason? })` creates a normal Session/SessionStudent and TrialSession atomically; it validates participants, conflicts and Zoom links and reserves no paid credit for the trial Student.

- [ ] **Step 1: Write failing API/helper tests** for Student self-request, linked Guardian request, unrelated Guardian denial, other-academy denial, duplicate concurrent request, and invalid entitlement state.
- [ ] **Step 2: Run focused API/helper unit tests** with Prisma transaction boundaries mocked and localhost-only Jest guard; keep DB-backed concurrency verification pending until isolated PostgreSQL is available.
- [ ] **Step 3: Implement transaction-scoped request creation and review transitions** with a row lock plus pending-request partial unique index. Declining preserves the request row and returns a conflict-safe, requestable entitlement.
- [ ] **Step 4: Implement Admin/Supervisor schedule action** by reusing `resolveParticipants`, `assertTeacherFree`, Zoom validation and existing notification job helpers. Server verifies entitlement and trial link; it never trusts a client-supplied "free" flag.
- [ ] **Step 5: Add tests** for paid reservation unchanged, trial Student no reservation, mixed group paid Students still reserved, teacher conflict rollback, final schedule differing from preferred time, and cancellation/reschedule preserving the opportunity.
- [ ] **Step 6: Run focused tests, ESLint on changed files, and typecheck.**

### Task 3: Integrate reports, attendance, cancellation and no-show decisions

**Files:**
- Modify: `webapp/app/api/sessions/[id]/students/[studentId]/report/route.ts`
- Modify: `webapp/app/api/reports/[id]/review/route.ts`
- Modify: `webapp/app/api/sessions/[id]/route.ts`
- Create: `webapp/app/api/admin/trials/[entitlementId]/disposition/route.ts`
- Modify: `webapp/lib/reports/settlement-seam.ts`
- Create: `webapp/lib/trials/complete-trial.ts`
- Test: `webapp/tests/trial-settlement.test.ts`
- Test: `webapp/tests/trial-lifecycle.test.ts`

**Interfaces:**
- Settlement identifies a trial only by `TrialSession` linked to the persisted `SessionStudent`; no request payload can bypass paid settlement.
- `completeTrialOccurrence(tx, { reportId, reviewerId, attendanceOutcome })` records the report-linked decision and lifecycle event in the same approval transaction.
- `POST /api/admin/trials/[entitlementId]/disposition` input is `{ action: "CLOSE" | "GRANT_ADDITIONAL", reason: string }`; `GRANT_ADDITIONAL` closes the reviewed no-show entitlement and creates one new `ADMIN_AUTHORIZED` entitlement in the same transaction.
- A cancellation records the occurrence and returns the entitlement to requestable state. Rescheduling retains the same association.

- [ ] **Step 1: Write failing tests** for trial attended approval (payroll follows existing duration/rate, no subscription ledger deduction), absent outcome (no payroll/deduction), and ordinary paid report settlement unchanged.
- [ ] **Step 2: Run focused settlement unit tests** with mocked transaction delegates and localhost-only Jest guard; database rollback/race verification remains pending until isolated local PostgreSQL is available.
- [ ] **Step 3: Implement the narrow settlement branch** that skips paid reservation/deduction only for a valid trial-associated SessionStudent; preserve the current teacher payroll and transaction rollback behavior.
- [ ] **Step 4: Add lifecycle tests** for submitted/rejected/resubmitted report, explicit Admin/Supervisor approval, cancellation, rescheduling, immutable history, group-member isolation and no-show requiring an explicit staff disposition.
- [ ] **Step 5: Implement cancellation and no-show transitions** in the existing transaction boundaries. An additional opportunity is a new Admin-authorized record with a reason; absence does not silently re-open or grant one.
- [ ] **Step 6: Run focused reports/settlement tests, ESLint and typecheck.**

### Task 4: Record conversion only at confirmed first payment

**Files:**
- Modify: `webapp/lib/payments/settlement.ts`
- Modify: `webapp/app/api/invoices/[id]/confirm/route.ts` only if shared settlement lacks caller context
- Modify: `webapp/app/api/payments/paymob/webhook/route.ts` only if it does not already use shared settlement
- Create: `webapp/lib/trials/record-conversion.ts`
- Test: `webapp/tests/trial-conversion.test.ts`

**Interfaces:**
- `recordFirstPaidTrialConversion(tx, { academyId, studentId, invoiceId, confirmedAt }): Promise<boolean>` may create one conversion only for a Student with trial history and the first authoritative paid subscription; duplicate settlement is an idempotent no-op.

- [ ] **Step 1: Write failing tests** for pending invoice, first confirmed payment, repeated Admin confirmation, webhook replay, pre-existing paid Student and no-trial Student.
- [ ] **Step 2: Run focused payment/trial unit tests** with mocked transaction delegates and localhost-only Jest guard; verify pending invoice creates no conversion and no notification. Keep transaction integration checks pending until isolated local PostgreSQL is available.
- [ ] **Step 3: Integrate conversion recording into the shared payment transaction** so invoice, subscription, ledger and conversion commit or roll back together.
- [ ] **Step 4: Verify** both manual Admin confirmation and signed webhook paths use the shared settlement and cannot double-count conversion.
- [ ] **Step 5: Run focused payment suites, ESLint and typecheck.**

### Task 5: Build role-safe trial management and localized surfaces

**Files:**
- Create/modify: `webapp/app/[locale]/admin/trials/` and existing Admin navigation
- Create/modify: `webapp/app/[locale]/supervisor/trials/` and existing Supervisor navigation
- Create/modify: Student and Guardian dashboard/booking components under `webapp/app/[locale]/student/` and `webapp/app/[locale]/guardian/`
- Modify: assigned Teacher session/report surface only where it needs to display trial context
- Modify: `webapp/messages/ar.json`, `webapp/messages/en.json`
- Test: focused existing dashboard/component suites and locale parity checks

**Interfaces:**
- Admin/Supervisor see request queue, schedule, completion evidence, attendance and audited no-show decision; Supervisor payloads contain no monetary fields.
- Student sees only own entitlement/request/session. Guardian sees only linked Student children. Teacher sees assigned session and submits the existing report without financial/trial-admin controls.
- Reuse existing dashboard components, forms, tables, design tokens, locale conventions and API error presentation.

- [ ] **Step 1: Add component tests** for empty, loading, failure, submitted, scheduled, cancelled, report-pending, completed and review-required states.
- [ ] **Step 2: Add server authorization tests** for Admin, Supervisor, assigned Teacher, Student and linked/unlinked Guardian; verify academy scope and finance-field absence.
- [ ] **Step 3: Implement Admin/Supervisor queue and scheduling controls** using the APIs from Task 2.
- [ ] **Step 4: Implement Student/Guardian request and status views** using existing navigation and form patterns; no account creation or OTP from the trial flow.
- [ ] **Step 5: Add Teacher trial context to the existing session/report view** without changing report schema or adding incentives.
- [ ] **Step 6: Add matching Arabic and English strings** and verify JSON/key parity, RTL/LTR direction and accessibility labels.

### Task 6: Reuse notification infrastructure safely

**Files:**
- Modify: existing notification composition in `webapp/lib/notifications/` only if a supported event can express the approved trial communication
- Modify: `webapp/messages/ar.json`, `webapp/messages/en.json`
- Test: notification composition/job tests

- [ ] **Step 1: Inspect existing worker templates, locale selection, deduplication and provider routing**; record supported events and recipients in the trial progress log.
- [ ] **Step 2: Add failing tests** for supported trial notification job deduplication and redacted payload; verify no secrets, free text, Zoom URL or live provider is used.
- [ ] **Step 3: Reuse the existing job/provider path** only for events it can correctly render. If no suitable event exists, leave that notification out and record the precise gap; do not create a second notification system or send live messages.
- [ ] **Step 4: Run focused notification tests and localization checks.**

### Task 7: Resolve eligibility for existing Student profiles

**Files:**
- Create or extend: `webapp/lib/trials/eligibility.ts`
- Modify: `webapp/lib/trials/grant-entitlement.ts`, `webapp/lib/trials/requests.ts`, `webapp/app/api/trials/route.ts`, and existing authenticated Student/Guardian dashboard data helpers
- Test: existing trial entitlement/request suites; add `webapp/tests/trial-eligibility.test.ts` if no focused suite exists

**Interfaces:**
- `type TrialEligibilityResult = { eligible: boolean; reason: "ELIGIBLE" | "PAID_HISTORY" | "TRIAL_HISTORY"; existingEntitlement: TrialEntitlement | null }`.
- `getTrialEligibility(tx: Prisma.TransactionClient, { academyId, studentId }: { academyId: string; studentId: string }): Promise<TrialEligibilityResult>`.
- `ensureAutomaticTrialEntitlement(tx: Prisma.TransactionClient, { academyId, studentId, actorId }: { academyId: string; studentId: string; actorId: string }): Promise<TrialEntitlement | null>` returns/reuses the existing automatic entitlement, creates exactly one if eligible, or returns `null` when prior paid/trial activity excludes automatic eligibility. It does not create sessions or affect paid records.
- First-use creation occurs only after Student self-authorization or verified Guardian-child relationship and inside the existing Prisma transaction; unique constraints remain the concurrency backstop.

- [x] **Step 1: Write failing tests** for paid-history exclusion, consumed-trial exclusion, duplicate-entitlement and duplicate-request races, and an eligible linked Guardian request.
- [x] **Step 2: Run** the localhost-only focused eligibility suite and observe behavior failures before implementation; no network/database connection.
- [x] **Step 3: Implement eligibility using authoritative persisted paid-invoice, initial-purchase/session-deduction ledger, and trial-entitlement history.** Never infer from remaining credit balance alone, contact details, public Application data, or client-supplied flags.
- [x] **Step 4: Materialize one entitlement idempotently** for authenticated existing/new Student use and resolve it for Student/authorized Guardian requests without adding an entitlement to a Student with prior trial/paid history.
- [x] **Step 5: Run** focused entitlement/request suites, full Jest, typecheck, targeted ESLint and `git diff --check`; confirm there is no schema/migration change. Full Jest: 36 suites / 178 tests passed. Real database concurrency remains pending.

### Task 8: Complete Admin grants and staff trial operations

**Files:**
- Modify: `webapp/app/[locale]/admin/students/`, existing Student profile/search surfaces, `webapp/app/[locale]/admin/trials/`, the existing Supervisor operational navigation/surface, and `webapp/app/_components/trials/`
- Modify only where missing: `webapp/app/api/admin/trials/`, existing trial grant/disposition/scheduling handlers, `webapp/lib/trials/`
- Test: create/extend `webapp/tests/trial-admin-management.test.tsx`

**Interfaces:**
- Reuse the current trial list, entitlement grant/disposition, session scheduling/update, report review and messaging APIs. Add only missing real mutations; do not build a parallel trial API or a second staff dashboard.
- Admin's existing Student-management search/profile exposes eligibility/history and Grant Free Trial. Reuse an available entitlement; otherwise grant the automatic eligible opportunity or an exceptional additional opportunity only with a non-empty reason and Admin authorization.
- Admin and Supervisor operational views expose request decision/reason, assigned teacher, approved duration, final schedule, Zoom management, attendance/report review and lifecycle status. Supervisor responses and UI never include rates, earnings, invoices or other financial values. Exceptional entitlement grant remains Admin-only.

- [ ] **Step 1: Write failing API/component tests** for searchable/paginated trial states, an Admin granting/reusing a regular entitlement, a reason-required exceptional grant, direct scheduling without a student request, Supervisor denial of exceptional grants, and public requests remaining separate from existing account identity until authorized review.
- [ ] **Step 2: Add failing tests** for approve/reject-with-reason, assign/change teacher, schedule/reschedule/cancel, Zoom update, attendance/report review, completion approval/revision, no-show disposition and follow-up/conversion status. Assert each control uses an authorized mutation and Supervisor payloads contain no financial fields.
- [ ] **Step 3: Run** `npm test -- --runInBand tests/trial-admin-management.test.tsx` from `webapp/`. Expected: the new UI/API management cases fail for missing behavior before implementation.
- [ ] **Step 4: Connect existing Student search/profile and staff navigation** to actionable trial management. Preserve accessible confirmation, loading/disabled, empty, success, validation and network-error states with Arabic/English localization.
- [ ] **Step 5: Implement only missing server mutations** through existing transactional trial/session/report boundaries; retain Admin-only exceptional grants and existing academy/role checks.
- [ ] **Step 6: Run** `npm test -- --runInBand tests/trial-admin-management.test.tsx`, relevant `npx eslint ...`, locale-key parity and `npm run typecheck`. Expected: focused tests, lint, locale parity and typecheck pass.
- [ ] **Step 7: Run the Impeccable detector once** and batch any material fixes before desktop/mobile visual verification.
- [ ] **Step 7: Run the Impeccable detector once** and batch any material fixes before desktop/mobile visual verification.

### Task 9: Complete Student, Guardian and Teacher trial workflows

**Files:**
- Modify: existing Student and Guardian dashboard/booking surfaces, `webapp/lib/dashboard/`, `webapp/app/[locale]/teacher/`, `webapp/app/_components/trials/`, and trial locale strings
- Modify only where absent: role-scoped trial/session read APIs; use existing session request, secure Zoom-join, report and review-status routes
- Test: create/extend `webapp/tests/trial-role-surfaces.test.tsx`

**Interfaces:**
- Student sees own entitlement/request/session state, preferred time, assigned teacher, approved duration, locale/timezone-correct schedule and an authorized Zoom join action; never expose raw links outside the existing secure join path.
- Guardian receives equivalent views separately for each linked child and can request for each; never read unrelated Student identifiers or details.
- Student/Guardian schedule changes use existing cancellation/rescheduling request rules. Teacher trial sessions use the existing session details and per-student report flow; do not create a second report system.
- Completed-trial subscription follow-up links to the existing authorized billing/contact workflow; conversion displays as confirmed only from authoritative payment settlement.

- [ ] **Step 1: Write failing tests** for an eligible existing Student with no stored entitlement, an ineligible zero-credit Student with paid history, separate linked Guardian children, unlinked-child denial, duplicate submission prevention and network-error recovery.
- [ ] **Step 2: Add failing tests** for scheduled details/teacher/duration/authorized Zoom join, completed/follow-up state, Teacher trial identification, ordinary report submission and returned-report revision.
- [ ] **Step 3: Run** `npm test -- --runInBand tests/trial-role-surfaces.test.tsx` from `webapp/`. Expected: the new role workflow cases fail for missing behavior rather than test setup.
- [ ] **Step 4: Connect dashboard navigation and role-safe components** to the existing request, session-request, join and report APIs; localize validation/status feedback and keep submission disabled while requests are in flight.
- [ ] **Step 5: Run** `npm test -- --runInBand tests/trial-role-surfaces.test.tsx`, Arabic/English key parity, RTL/LTR rendering, keyboard/accessibility checks, relevant ESLint and `npm run typecheck`. Expected: all runnable focused checks pass.
- [ ] **Step 6: Run the Impeccable detector once** for changed family/teacher UI and verify rendered desktop/mobile states where safe browser infrastructure exists.

### Task 10: Verify the five-role workflow in Playwright

**Files:**
- Inspect `webapp/playwright.config.ts` and `webapp/e2e/support/`; restore/create test helpers only after validating their full behavior and fail-closed database guard
- Modify/create: `webapp/e2e/free-trial-workflow.spec.ts`

**Interfaces:**
- The current config loads `.env`, references missing global setup/teardown files, may start real OpenWA, and shells through missing `sh`. Do not execute it unchanged. Only run with explicit localhost-only DB variables, missing-safe setup/teardown, local provider doubles and `E2E_WHATSAPP=off`; never connect to `.env`'s Supabase host or live WhatsApp.

- [ ] **Step 1: Verify E2E setup/teardown, fixture seeding/cleanup, dotenv behavior, provider routing and server environment are bounded to an isolated local test database. If PostgreSQL/Playwright support cannot be established safely, record the exact blocker and do not claim E2E acceptance.**
- [ ] **Step 2: Write failing role-flow tests** for Admin grant/operations, Supervisor operations and finance isolation, Teacher report, Student request, Guardian linked-child request, public identity review, permissions, navigation and confirmed conversion state.
- [ ] **Step 3: Run** `npx playwright test e2e/free-trial-workflow.spec.ts --project=chromium` with `DATABASE_URL` restricted to isolated local PostgreSQL and explicit test DB guard, in both `ar` and `en` desktop/mobile contexts. Expected: five-role/public journeys pass with no external service or database access.
- [ ] **Step 4: Fix only confirmed trial defects, rerun affected specs, and save actual browser artifacts/results without committing secrets or temporary data.**

### Task 11: Final review, migration safety and handoff

**Files:**
- Update: `docs/context/`, `docs/specs/PROGRESS.md`, this plan, and `.superpowers/sdd/` execution evidence
- Review: all changed source, tests, migration SQL, generated localization and Git diff

- [ ] **Step 1: Run** `npm test -- --runInBand`, `npm run typecheck`, relevant `npx eslint ...`, `npx prisma validate`, `npm run db:generate`, locale parity and `git diff --check`. Expected: all available code checks pass.
- [ ] **Step 2: Run** the complete trial Playwright role matrix only against isolated local PostgreSQL; report missing infrastructure as pending rather than passing.
- [ ] **Step 3: Review migration SQL** for additive constraints only; confirm no production DB access, data backfill, remote push or deployment.
- [ ] **Step 4: Update** current branch/workspace, task statuses, test commands/results, known blockers and next action in Shared Context and SDD evidence.
- [ ] **Step 5: Request a focused code review and resolve actionable findings before declaring Free Trial verified.**

## Migration and operational safety

Schema migration is additive only. Generate/apply it only against the isolated local test database or an explicitly approved non-production target. Never reset a shared DB, use the configured Supabase URL, bulk-backfill existing students, or run production deployment. Keep Playwright provider doubles local and inert.

## 2026-12-01 implementation status

- Task 1: trial schema, new-profile entitlement helper, and focused entitlement/identity tests were implemented previously; Task 7 extends eligibility to existing profiles.
- Task 2: request helper and schedule helper implemented with academy/self/guardian checks.
- Task 3: persisted TrialSession settlement branch and no-show disposition implemented.
- Task 4: conversion recording integrated into signed webhook and manual Admin confirmation transactions.
- Task 5: basic Student, Guardian, Admin and Supervisor surfaces were added using existing dashboard shells; the Admin trial management page is read-only and the required operational actions remain incomplete.
- Tasks 7-9: pending in this continuation: existing-profile eligibility, actionable Admin/Supervisor controls, and complete Student/Guardian/Teacher experiences.
- Task 10 Playwright, database-backed migration/concurrency verification, and Task 11 final acceptance review remain pending until safe isolated infrastructure is available.
