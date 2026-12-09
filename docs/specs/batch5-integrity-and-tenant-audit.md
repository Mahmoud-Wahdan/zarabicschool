# Batch 5 — data-integrity inventory (B5-12/B5-13) and tenant-isolation audit (B5-14)

Date: 2026-12-08 (night). Scope: the working tree on `remove_overTime_addsomeFetueres`, uncommitted. Mocked unit tests check application logic only. **No real-database verification was possible**: the disposable PostgreSQL binaries under `webapp/e2e/.run/package/native` are gone, and installing a new PostgreSQL needs owner approval. Every database-enforced item below is "constraint present in migration SQL, not exercised".

## B5-12 / B5-13 — critical invariants

| # | Invariant | Enforced by | Verification |
|---|---|---|---|
| I-1 | One active reservation per (session, student) | partial unique `session_reservations_active_session_student_key` (existing) | constraint present; not exercised |
| I-2 | One lesson deduction per (session, package) | partial unique `subscription_ledger_session_subscription_deduction_key` (existing); corrections use ±1 `ADMIN_ADJUSTMENT` after a restore | constraint present; logic mocked (`batch5-attendance-settlement`) |
| I-3 | A deduction has a source (report or resolution) | deferred trigger `subscription_ledger_deduction_source` (existing); corrections deduct with `report_id` or as an adjustment | constraint present; logic mocked |
| I-4 | One teacher credit per session (original and makeup pay separately; group pay once) | partial unique `payroll_ledger_one_session_credit_key` (existing); `creditTeacherForSession` uses ON CONFLICT DO NOTHING | constraint present; logic mocked |
| I-5 | Ledgers and history are append-only | `*_append_only` triggers on subscription/payroll ledgers (existing), `session_events` (B5-01), `report_versions`, `report_events` (new) | triggers in SQL; not exercised |
| I-6 | Protected makeup entitlement never becomes free balance (E2) | reservation stays RESERVED; `transferHold` releases and re-reserves on the same package in one transaction; expiry excludes reserved units | logic mocked |
| I-7 | One outstanding makeup per chain and student; no branches | source row locked FOR UPDATE + chain walk inside the serializable transaction (`runSerializable`) | logic mocked; concurrency not exercised |
| I-8 | Group pay decided once | per-session `pg_advisory_xact_lock` + I-4 | logic mocked; concurrency not exercised |
| I-9 | Auto-MISSED never overrides a report or click | session row lock + re-check + conditional update | logic mocked |
| I-10 | Approval settles once; re-approval never resettles | conditional SUBMITTED→APPROVED claim (existing) + `settledAt` check | logic in route; not exercised |
| I-11 | One pending reopening request per (session, student) | partial unique `session_report_reopenings_one_pending_key` (new) | constraint present; not exercised |
| I-12 | Payment settles once; a second payment grants nothing | `webhook_events` / `payment_attempts.raw_event_hash` uniques and the DUPLICATE_PAYMENT claim (existing) | existing tests |
| I-13 | Low-credit notice once per episode | conditional claim on `students.low_credit_notified_at` | logic mocked |

Pending owner-approved environment: apply the six new migrations to a disposable database, run `prisma migrate diff` (schema vs. migrations), then targeted tests for I-1..I-4, I-7 and I-8 under real concurrency (Q17).

## B5-14 — tenant isolation audit

Method: every `app/api/**/route.ts` was scanned for Prisma queries in files with no `academyId` reference, and for `findUnique({ where: { id } })` without an academy check. Flagged routes were read by hand.

- **Flagged:** `billing/subscriptions` and `billing/subscriptions/[id]/cancel` are scoped by `billingSubscriptionScope` (academy and payer), so they pass. `whatsapp/status` is a verified provider webhook matched by provider message id and session; it has no tenant input, so it passes.
- **`findUnique` by id without an academy check:** none.
- **New Batch 5 routes:** each resolves through `findFirst({ where: { id, academyId } })` or a service that does. The history triggers also reject cross-academy actors (`session_events_same_academy`).
- **Worker:** processes academies explicitly (`auto-missed` iterates academies; jobs carry `academyId`).
- **Storage:** application media signs URLs only after an academy-scoped lookup.
- **Result:** no cross-tenant gap found by this method. It is a static audit; no cross-tenant runtime tests were run.

## Real-database verification (2026-12-09, B5-13 closed)

Disposable PostgreSQL 17.12 (official binaries from `@embedded-postgres/windows-x64`, installed in the session scratchpad, loopback only, never connected to a shared database). Script: `webapp/scripts/verify-batch5-db.ts` (refuses non-local hosts). Results:

- All 62 migrations applied from an empty database; `prisma migrate diff` shows no Batch 5 drift (only the 19 known cosmetic renames).
- Upgrade on a populated pre-Batch-5 database (migrations up to `20261208100000`, two academies, an existing group session and reports): the nine new migrations applied, row counts unchanged, new columns NULL on existing rows, the tenant audit (138 queries) found 0 violations, pre-Batch-5 style writes still succeed, a cross-tenant roster insert is refused.
- 25/25 checks on the real constraints and real lib code: tenant isolation (8), I-1, I-2, I-3, I-4 (8 concurrent credit attempts → 1), I-5 (4), I-7 (2 concurrent makeup bookings → 1), I-8 (6 concurrent last approvals → 1 credit), the four group payroll policies including concurrency and policy change, I-11, I-13 (5 concurrent checks → 1 notice).
- `npm run db:verify` (read-only release check): 31/31 on both local databases.

Not covered: I-9 (auto-MISSED vs a concurrent report) and I-10 (the route-level approval claim) beyond the unit tests; I-12 relies on the existing payment idempotency tests. Tenant isolation is now enforced in the database (migration `20261209100000`), in addition to the static route audit (B5-14).
