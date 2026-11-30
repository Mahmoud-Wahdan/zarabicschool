# Data Integrity and Duplicate Prevention — Preliminary Implementation Plan

> **Status: DOCUMENTATION ONLY — implementation is deferred until the Free Trial is verified and the owner separately authorizes this phase.**

**Goal:** Build a verified inventory and implement only owner-approved integrity safeguards for duplicate and replay-prone workflows.

**Architecture:** Inspect existing Prisma constraints, transactions, idempotency seams and tests. For each authorized workflow, reproduce the race/replay, add a failing test, and add the smallest database/transaction fix without rewriting historical data.

**Tech Stack:** Existing Next.js/TypeScript, Prisma 7/PostgreSQL, Jest and isolated local integration fixtures.

**Spec:** `docs/superpowers/specs/2026-11-30-data-integrity-design.md`

## Global Constraints

- No automatic account merge/deletion or inferred identity matching.
- No destructive migrations, production data access/modification, deployment or remote push.
- Do not implement until Free Trial is verified and separate owner authorization is recorded.
- Prefer database constraints and atomic transaction patterns over check-then-write when the invariant is confirmed.
- Use tests against isolated local PostgreSQL; never use the configured Supabase `.env`.
- Preserve ledgers, attendance decisions, application history and audit records.

## Preliminary task sequence (not started)

### DI-01: Inventory concrete integrity invariants

**Files:** `webapp/prisma/schema.prisma`, `webapp/prisma/migrations/`, `webapp/tests/`, `docs/specs/test-backlog.md`, relevant route/service files found by tracing.

- [ ] Build a table of entity invariant, current constraint, transaction boundary, replay source, and current tests.
- [ ] Reproduce only documented duplicate/race paths using isolated local test fixtures.
- [ ] Separate confirmed invariants from owner decisions; stop any ambiguous identity/retention policy for authorization.
- [ ] Rank only evidence-backed risks and update this plan after authorization.

### DI-02: Prioritize approved workflow fixes

**Files:** determined after DI-01; no implementation file is selected yet.

- [ ] For each approved risk, identify one owner, one minimal invariant and one test that fails first.
- [ ] Specify migration impact and existing-row preconditions before touching schema.
- [ ] Split independent work by domain; exclude all unapproved cross-cutting cleanup.

### DI-03: Implement one approved invariant at a time

**Files:** only those specified by the approved task-level plan.

- [ ] Write and run the focused failing test.
- [ ] Add the narrow transaction/constraint guard and retain all history.
- [ ] Run focused tests, Prisma validation/generation, typecheck, relevant ESLint and diff checks.
- [ ] Review the migration for destructive SQL and validate against isolated local data.
- [ ] Request code review before moving to the next independent invariant.

### DI-04: Final integrity verification and handoff

- [ ] Run the approved regression suites and replay/concurrency tests.
- [ ] Record exact commands/results, unresolved risks and any unavailable checks.
- [ ] Verify no production connection, destructive migration, account merge/deletion, push or deployment occurred.

## Required safety gate

Do not run `prisma migrate dev`, deploy, reset, seed, backfill, or cleanup against any remote/shared database. Confirm the exact local database host and isolated database name before any integration test or migration command. This plan does not authorize implementation.
