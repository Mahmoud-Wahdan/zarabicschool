# Data Integrity and Duplicate Prevention — Preliminary Design

## Intent

After the Free Trial workflow is implemented and verified, systematically prevent duplicate records and inconsistent state across account provisioning, enrollments, requests, bookings, report settlement, billing and notification processing. This is a separate application-wide phase and is not authorized for implementation in this stage.

## Goals

- Map existing uniqueness constraints, transaction boundaries, idempotency keys and known duplicate checks.
- Identify race-prone workflows where application-only checks can admit duplicate state.
- Preserve history and existing account/payment/attendance behavior while adding tested database backstops where justified.
- Make replay behavior explicit for APIs, webhooks, workers, retries and concurrent staff actions.
- Keep every change narrowly scoped, academy-safe and additive.

## Non-goals

- No automatic account merge/deletion, bulk cleanup, production data correction, OTP, authentication redesign, destructive migration or broad rewrite.
- No assumed global identity policy, contact normalization rule, retention policy or cross-academy uniqueness rule.
- No implementation before the Free Trial is verified and the owner separately authorizes this phase.

## Approaches considered

1. **Evidence-first, workflow-by-workflow integrity review (selected).** Trace a specific duplicate/inconsistency path, add a failing concurrency/replay test, then introduce the smallest database/transaction guard. This preserves current architecture and limits migrations.
2. **Global deduplication/backfill migration.** Rejected because identity equivalence and production cleanup rules are not approved, and historical records must not be deleted or merged automatically.
3. **Application-only duplicate checks.** Rejected as the sole defense where races/replays can bypass a prior read; database constraints and transaction semantics should be added only after the existing intended uniqueness rule is confirmed.

## Candidate workstreams (inventory, not approved requirements)

- Account/Application provisioning: repeated approval, username/contact collisions, guardian-child links, and partial success across account creation and messaging.
- Trial and enrollment: one automatic entitlement, duplicate booking requests, one trial occurrence association, and payment-confirmed conversion idempotency.
- Sessions/reports/attendance: concurrent schedule changes, duplicate per-student reports, approval replay, reservation consistency and immutable outcomes.
- Payments/ledgers/payroll: signed webhook replay, invoice/subscription settlement, unique ledger rows, adjustment reversal and payout reconciliation.
- Notifications/workers: unique dedup keys, claim/lease races, retry boundaries, provider delivery callbacks and redacted payloads.
- Cross-cutting database integrity: academy-consistent relations, nullable uniqueness, partial indexes, transaction isolation and migration deployment readiness.

## Constraints and safety

- Review `docs/specs/test-backlog.md`, current Prisma schema, SQL migrations, security/data-layer conventions and existing tests before selecting tasks.
- Each candidate requires a reproducible failure or documented invariant and a focused regression test.
- Never infer identity from phone/email alone or merge records automatically. Human review is required for ambiguous possible duplicates.
- Preserve append-only ledgers, report/attendance decisions, session history and audit records.
- All proposed migrations must be additive, reversible where practical, and include existing-row impact analysis; no production DB access/modification.
- Use a private isolated test DB and deterministic, non-live provider doubles.
- No new dependency or cross-cutting schema change without a specific measured need and owner authorization.

## Acceptance for a future phase

The future work begins only after separate authorization. It must present an evidence-based inventory, ranked risks, explicit approved invariants, per-workstream tests/migrations, safe rollout/rollback notes and actual validation evidence. No candidate becomes a requirement solely by appearing in this inventory.

## Open decisions for the future phase

- Which duplicate classes and workflows are in scope after the trial phase.
- Approved uniqueness semantics for usernames, phone/email contacts, applications and identity across academies.
- How ambiguous duplicate candidates are reviewed without merging/deleting accounts.
- Which workflows require idempotent replay guarantees and their retention window.
- Non-production migration rollout and data-repair approval process.
- Any numeric concurrency/performance target.

These are intentionally unresolved; do not implement a global policy by assumption.
