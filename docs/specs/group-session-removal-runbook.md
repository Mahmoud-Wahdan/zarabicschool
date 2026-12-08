# Group session removal — release runbook (Batch 5, R70)

> Historical record. The owner superseded this procedure with the academy group scheduling visibility setting. The SQL below is excluded from the release.

Owner decision 2026-12-08 (final): Group Sessions are removed from the business model, history included. Every
session has exactly one teacher and one student. This runbook covers the three Batch 5 migrations that make
the database match:

| Order | Migration | Kind |
|---|---|---|
| 1 | `20261208090000_remove_group_sessions` | **Destructive.** Deletes group sessions, group series and the rows that exist only because of them; drops `sessions.session_type`, `recurrence_series.session_type` and enum `SessionType`. Stops on any money/audit link. |
| 2 | `20261208100000_session_events` | Additive. Append-only session history with tenant, actor and role triggers. |
| 3 | `20261208110000_private_sessions_only` | Additive. Unique student per session; a deferred trigger keeps exactly one student at commit. |

Status: **prepared and verified on a disposable local database only** (synthetic rows, real `prisma migrate
deploy`, 28/28 checks, 2026-12-08). Not applied to any shared, staging or production database. The owner
runs every step below; nothing here is run by the agent.

## 0. Backup

1. Take a point-in-time backup / snapshot of the production database (Supabase dashboard → Database →
   Backups, or `pg_dump --format=custom` with the direct URL). Confirm it finished and note its timestamp.
2. Keep the snapshot until step 6 passes and the release has run for at least one full week.

## 1. Read-only inventory (counts and ids only)

Run against the target database inside a read-only transaction. It changes nothing.

```sql
BEGIN TRANSACTION READ ONLY;

-- What would be removed.
SELECT status, (scheduled_start > now()) AS future, count(*) FROM sessions WHERE session_type = 'GROUP' GROUP BY 1, 2;
SELECT status, count(*) FROM recurrence_series WHERE session_type = 'GROUP' GROUP BY 1;
WITH g AS (SELECT id FROM sessions WHERE session_type = 'GROUP'),
     r AS (SELECT id FROM reports WHERE session_id IN (SELECT id FROM g))
SELECT 'session_students' t, count(*) FROM session_students WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'reports', count(*) FROM r
UNION ALL SELECT 'report_attachments', count(*) FROM report_attachments WHERE report_id IN (SELECT id FROM r)
UNION ALL SELECT 'session_reservations', count(*) FROM session_reservations WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'notification_jobs', count(*) FROM notification_jobs WHERE session_id IN (SELECT id FROM g) OR report_id IN (SELECT id FROM r)
UNION ALL SELECT 'session_requests', count(*) FROM session_requests WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'complaints', count(*) FROM complaints WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'session_evaluations', count(*) FROM session_evaluations WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'private replacements linked to a group session', count(*) FROM sessions WHERE replacement_for_session_id IN (SELECT id FROM g) AND session_type = 'PRIVATE';

-- Blockers: any non-zero row stops migration 1 (see step 2).
WITH g AS (SELECT id FROM sessions WHERE session_type = 'GROUP'),
     r AS (SELECT id FROM reports WHERE session_id IN (SELECT id FROM g))
SELECT 'subscription_ledger' t, count(*) FROM subscription_ledger WHERE session_id IN (SELECT id FROM g) OR report_id IN (SELECT id FROM r)
UNION ALL SELECT 'payroll_ledger', count(*) FROM payroll_ledger WHERE session_id IN (SELECT id FROM g) OR report_id IN (SELECT id FROM r)
UNION ALL SELECT 'attendance_resolutions', count(*) FROM attendance_resolutions WHERE session_id IN (SELECT id FROM g)
UNION ALL SELECT 'consumed reservations', count(*) FROM session_reservations WHERE session_id IN (SELECT id FROM g) AND status = 'CONSUMED'
UNION ALL SELECT 'trial sessions', count(*) FROM trial_sessions ts JOIN session_students ss ON ss.id = ts.session_student_id WHERE ss.session_id IN (SELECT id FROM g);

-- Private sessions that would break migration 3 (must be 0; the unique index cannot be created otherwise).
SELECT count(*) AS private_sessions_without_exactly_one_student FROM sessions s
 WHERE s.session_type = 'PRIVATE' AND (SELECT count(*) FROM session_students ss WHERE ss.session_id = s.id) <> 1;

ROLLBACK;
```

Record the counts in `docs/context/HANDOFF.md` (counts only — no names, phones, links or amounts).

## 2. Financial reconciliation (only if a blocker count is non-zero) — OWNER DECISION

Migration 1 never disables the append-only protection on `subscription_ledger`, `payroll_ledger` or
`attendance_resolutions`. Those rows reference sessions with `ON DELETE RESTRICT`, so a group session that
carries money cannot be deleted without changing a protected row. When the inventory shows blockers, the
owner chooses one option **before** step 4; the chosen SQL is then reviewed and recorded in
`docs/context/DECISIONS.md`.

| Option | What happens | Money effect | Needs |
|---|---|---|---|
| **A (recommended) — detach and keep the money** | One audited, one-off script: inside one transaction, temporarily disable only the append-only trigger of the affected tables, set `session_id`/`report_id` to NULL on exactly the inventoried ledger rows, delete the inventoried attendance-resolution rows, re-enable the triggers, and record the before/after counts. | None: every lesson deduction and teacher credit stays, so student balances and teacher earnings are unchanged. Only the link to the removed session disappears. | Explicit owner approval of the trigger bypass (directive §3.3, §4.1). |
| B — compensate, then detach | Write reversing entries (return lessons, reverse teacher credits) and then detach as in A. | Changes balances and teacher pay retroactively; conflicts with the forward-only policy (Q16/R71). | New financial policy. Not recommended. |
| C — keep those few group sessions | Remove only unlinked group sessions; keep the linked ones as history. | None. | Reverses the "history included" decision; the schema could not drop `session_type`. Not recommended. |

Payroll rows for teachers that were already disbursed are covered by option A (amounts untouched).

**Private sessions with more than one student** (blocker "private sessions with more than one student"):
a legacy session marked PRIVATE that holds two student rows cannot meet "one student per session". The owner
decides per session which student keeps it; the clean-up script for the other student's row (and its
reservation) is then prepared, reviewed and recorded before the migration is rerun. If such a session already
carries money, the ledger part follows the option chosen above.

## 3. Release order

The new code no longer reads `session_type`, and it writes session history fail-closed: until migration 2
exists, a reschedule or cancellation fails instead of losing its history. The old code still reads
`session_type`, which migration 1 drops. Therefore:

1. Announce a short maintenance window; stop the worker (`npm run worker` process on Railway).
2. `npx prisma migrate deploy` with `DIRECT_URL` set to the production direct URL (never `migrate reset` or
   `db push`).
3. Deploy the application build immediately after, then start the worker.
4. Run step 6.

The build (`next build`) does not run migrations; step 2 is always a separate, explicit command.

## 4. If migration 1 stops

Prisma prints `P3018` with the reason, for example
`Group session removal stopped: records need an owner decision first (subscription_ledger rows: 1)`.
Nothing was changed (verified). Prisma records the migration as failed; after reconciling (step 2):

```bash
npx prisma migrate resolve --rolled-back 20261208090000_remove_group_sessions
npx prisma migrate deploy
```

Report-attachment files in storage (Cloudinary) for deleted group reports are not deleted by the migration.
Their identifiers come from the step 1 inventory; removing the files is a separate, optional clean-up.

## 5. Rollback and recovery

- A failed migration changes nothing (one implicit transaction; verified).
- After a successful migration 1 there is no SQL rollback: the deleted group rows are gone by design. Recovery
  is a restore of the step 0 backup (to a new database first, then switch over), followed by redeploying the
  previous application build.
- Migrations 2 and 3 are additive; reverting them is not needed for recovery and must not be done by editing
  the applied migration files.

## 6. Post-migration checks

```sql
SELECT count(*) FROM information_schema.columns WHERE column_name = 'session_type';             -- 0
SELECT count(*) FROM pg_type WHERE typname = 'SessionType';                                      -- 0
SELECT count(*) FROM sessions s WHERE (SELECT count(*) FROM session_students ss WHERE ss.session_id = s.id) <> 1;  -- 0
SELECT count(*) FROM pg_indexes WHERE indexname = 'session_students_session_id_key';            -- 1
SELECT count(*) FROM pg_trigger WHERE tgname IN ('sessions_require_one_student', 'session_students_keep_one_student',
  'session_events_append_only', 'session_events_no_truncate', 'session_events_same_academy');   -- 5
```

Then `npm run db:verify` (read-only; payroll, ledger and settlement invariants) and `npx prisma migrate status`.
`prisma migrate diff` (database → schema) shows 19 pre-existing cosmetic constraint/index renames in the
teacher-rate and trial tables; none concerns Batch 5, and they are intentionally not "fixed" by a migration.

## Known limitation

The E2E fixtures `e2e/free-trial.spec.ts` and `e2e/notification-links.spec.ts` insert sessions as separate
autocommit statements (one inserts a session with no student). After migration 3 those inserts are refused
by design; the fixtures need a transaction that inserts the session and its one student together. E2E runs
are deferred in Batch 5, so this is recorded, not yet changed.
