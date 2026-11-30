# Default Teacher Hourly Rate and Payroll Safeguards

**Status:** Approved for implementation by the project owner on 2026-11-30.

## Intent

Prevent otherwise valid report approvals from failing solely because a teacher has no applicable custom rate at the session start. Give Admins an academy default rate and clear, localized control of custom/default policies while preserving approval-gated, atomic settlement and all posted payroll history.

## Confirmed policy

- An approved session report remains required before teacher earnings are credited. Report approval, attendance writes, student settlement, teacher credit, and settlement markers remain in the existing single transaction.
- Resolve compensation by the session's scheduled start, never by approval time: the latest applicable teacher policy event selects either its referenced custom rate or the latest applicable academy default rate.
- Existing teacher rates are historical custom-rate entries. New academy default rates and teacher policy events are additive effective-dated history. A teacher without a custom override uses the academy default.
- A teacher may switch back to the default with an explicit effective date. This is a new policy event; it does not delete or reactivate prior custom rates. The policy event remains in effect until a later custom-rate event.
- No applicable custom or default rate means settlement fails with `NO_TEACHER_RATE`; no zero or invented amount is permitted. The transaction rolls back and the report remains retryable after an Admin configures an applicable rate.
- Store rate snapshots as integer minor units. UI entry/display uses major units. EGP 100.00 is 10000 piastres; USD and EGP use two fractional digits in the current supported currencies.
- Persist source and applied rate reference on each session-credit ledger entry. Historical approved amounts, payout rows, and existing rates are never recalculated or deleted.
- Admin is the only role that can read or mutate financial settings. Supervisors receive only a localized, non-financial request to contact an Admin when approval is blocked.
- Never add overtime compensation or any new incentive. Apply the same settlement resolver to trial sessions when their separate workflow is authorized.

## Current architecture and confirmed issue

- `lib/payroll/rates.ts` queries only `TeacherRate` rows where `effectiveFrom <= session.scheduledStart`. A row created today cannot cover a session that started earlier; the report-review transaction then throws `NO_TEACHER_RATE`, rolling its conditional approval claim and all settlement writes back. The still-`SUBMITTED` report can be retried after rate configuration.
- `lib/reports/settlement-seam.ts` owns the approved-session credit inside the transaction started by `app/api/reports/[id]/review/route.ts`. The database partial unique index on session credits and conditional report claim already prevent duplicate credit; retain both.
- `app/api/admin/teacher-rates/route.ts` creates custom rates; teacher creation and Admin approval also create `TeacherRate` rows. All custom-rate creation paths must record the new policy event atomically with the rate.
- `app/_components/payroll/admin-payroll-panel.tsx` currently submits the raw numeric rate as `hourlyRateMinor` and labels the field "minor units". Teacher creation converts a major-unit value by multiplying by 100. The Admin balance card renders the raw rate value. Normalize these surfaces to major units and test conversion.
- `TeacherRate` and `PayrollLedger` are append-only for practical business purposes; existing rate rows and historical amounts must remain untouched. Existing session-credit rows have a custom rate reference, allowing their source metadata to be safely identified as custom.

## Design and approaches

1. **Append-only effective-dated default rates and policy events (selected):** introduce academy default-rate rows and per-teacher policy events (`CUSTOM` referencing an existing rate, or `ACADEMY_DEFAULT`). Backfill policy events from existing custom-rate rows. Add source-aware ledger metadata. This preserves current rate history, makes return-to-default explicit, and keeps session settlement deterministic.
2. **Store a default as an `AcademySetting` JSON value:** rejected because the current value is mutable and cannot represent effective-dated historical defaults or reliably explain prior sessions.
3. **Represent “use default” as a special `TeacherRate` row:** rejected because that table requires a positive amount and means a custom rate; a sentinel or copied default amount would conflate policy with value and could reactivate stale custom rows.

Policy events are a non-overlapping timeline: one event per teacher/effective instant, each policy applies until the next event. Academy defaults similarly allow one row per academy/effective instant and the latest row at or before a session is applicable. Custom/default policy transitions are persisted as append-only rows; equal-time policy conflicts are rejected by unique constraints and reported as a localized configuration conflict.

## Persistence and migration

- Add an effective-dated `AcademyTeacherRate` table: academy, positive integer hourly rate in minor units, ISO currency, effective start, actor, and creation time.
- Add `TeacherRatePolicyEvent`: academy, teacher, effective start, source (`CUSTOM` or `ACADEMY_DEFAULT`), optional custom `TeacherRate` reference, actor, and creation time. Enforce source/reference consistency and unique `(teacher_id, effective_from)`.
- Backfill one `CUSTOM` policy event from each existing teacher rate. Do not modify or delete existing rate rows.
- Add `PayrollLedger.rateSource` and `academyDefaultTeacherRateId`. Existing rows default to `TEACHER_CUSTOM` because existing settled credits already require `teacherRateId`. New custom credits retain `teacherRateId`; default credits reference the academy default row instead. Add a source-aware traceability constraint and the default-rate foreign key.
- Migration is additive apart from replacing the existing session-credit traceability CHECK with an equivalent source-aware CHECK; all pre-existing rows satisfy the new rule. No historical earnings/payout values are updated, and no rate amount is synthesized.
- No migration is applied during development without an isolated non-production database. No production data is read or changed.

## Application behavior and UI

- Custom-rate writes and their `CUSTOM` policy events are one transaction. “Return to Academy Default” appends an `ACADEMY_DEFAULT` event at an explicit effective date and never edits old custom rates.
- Academy default writes append a rate row and never overwrite earlier values. Admin chooses currency and effective date, including an explicit historical date for unpaid sessions.
- The Admin dashboard shows a prominent warning when there is no currently applicable academy default and links to `/admin/payroll#teacher-rate-settings`.
- The Admin payroll page shows a default-rate form/history, current applicable source and rate per teacher, custom-rate form/history, and a return-to-default action. Rate changes require a localized confirmation. Rate history is effective-dated and clearly labels source.
- A missing-rate approval error is rendered in the viewer locale with a direct Admin settings link for Admins. Supervisors see only an operational request for Admin intervention, without financial amounts or settings access.
- Currency values are converted exactly between decimal major units and integer minor units; do not use floating-point currency arithmetic for persisted values.
- Preserve existing dashboard components/tokens, keyboard focus, responsive layout, Arabic RTL and English LTR. No new dependency.

## Non-goals

- No change to approval requirements, settlement amount/duration formula, attendance, student credit policy, or payout history.
- No automatic recalculation of approved earnings, no silent fallback to zero, no new incentive/overtime logic.
- No Free Trial implementation, Data Integrity implementation, production deployment, or database access.

## Acceptance and tests

- Applicable custom rate wins over academy default; absent custom rate falls back to default at session start.
- A default-rate change and teacher custom-rate change affect only the applicable effective-date range. Returning to default prevents older custom rate reactivation.
- Exact effective-time boundaries, missing default, same-instant conflicts, academy isolation, role checks and supervisor response shape are tested.
- A failed report approval without a covering rate leaves the report retryable and writes no earnings/deductions/settlement markers. After an applicable default is configured, retry approves and settles once. Unapproved reports never create earnings; concurrent/repeated approvals never duplicate the per-session credit.
- Existing approved earnings and payouts remain byte-for-byte unchanged through resolver/migration behavior; migration validation confirms existing custom rates and ledger rows are preserved.
- EGP 100.00 converts to 10000 minor units and formats back to 100.00. USD follows the same two-digit convention.
- Test paths cover rate API, initial teacher creation/approval, manual payroll currency resolution, report settlement, Admin warning/settings UI, localized error UI, and both locale message files.
- Run focused Jest, TypeScript, ESLint, Prisma validation/generation, build, and `git diff --check`. Run Playwright only if the existing browser setup can run without `.env` or remote/production database access; otherwise record the exact blocker.

## Implementation calls and remaining risks

- The schema has no generic settings-backed rate history, so dedicated rate tables are the smallest reliable fit for the approved temporal rules.
- Existing rates are treated as custom because that is the only prior rate source in the schema and existing session credits reference those rows.
- Existing `.env` points to remote Supabase; tests must override database configuration with a localhost-only dummy/test URL and mock database access unless a verified isolated local PostgreSQL service is available.
- The new additive migration is required before deploying the application changes. Production configuration remains an explicit Admin setup step: configure the academy's initial rate and select its effective date; do not seed an arbitrary compensation value.
