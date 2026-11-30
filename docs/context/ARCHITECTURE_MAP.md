# Architecture Map

## Runtime and data flow

1. Localized pages live in `webapp/app/[locale]/`; shared shell and UI components live in `webapp/app/_components/`.
2. Server-rendered page data and API route handlers use the DAL in `webapp/lib/dal.ts` for role and academy checks. Mutations use existing request validation and same-origin helpers.
3. Domain logic is grouped under `webapp/lib/` (scheduling, credits, reports, attendance, payroll, dashboards, payments, notifications).
4. Prisma models and migrations are under `webapp/prisma/`. PostgreSQL is the source of truth; migrations use the project-approved process and must not be applied to production in this scope.
5. `webapp/lib/worker/` and `webapp/scripts/worker.ts` handle database-polled background work and notification delivery. OpenWA is behind the existing messaging provider interface.
6. `webapp/messages/ar.json` and `webapp/messages/en.json` supply UI strings through `next-intl`; keep their keys in parity.

## Relevant existing flows

### Scheduled lessons

`POST /api/sessions` and recurrence handlers validate participants and assignments, then use scheduling checks and credit reservation logic. Admin and Supervisor manage sessions; students, guardians and teachers receive role-scoped views. Zoom URLs are manually entered and validated; the platform has no Zoom API.

### Reports and attendance

`POST /api/sessions/[id]/students/[studentId]/report` records a per-student teacher report after the scheduled end. Admin or Supervisor review is handled by `/api/reports/[id]/review`; the existing settlement seam controls attendance and financial ledger effects. Group attendance remains per student. Existing report visibility rules are in `webapp/lib/reports/visibility.ts`.

### Dashboards

Admin and Supervisor share operational data helpers where safe, but Admin-only finance data is separate. Teacher and Student dashboard helpers are under `webapp/lib/dashboard/`; Guardian views are currently assembled per child. Extend these queries and existing UI patterns rather than duplicating session/report concepts.

## Current trial boundary

The current Prisma schema has `Session`, `SessionStudent`, `SessionReservation`, `Report`, `SubscriptionLedger` and `PayrollLedger`; it has no trial model or trial behavior. The current session types are not a trial type. Whether a trial needs a schema change, how it affects reservations and settlement, and its status transitions must be decided before implementation. Any required migration must be reviewed as additive and backwards-compatible; no destructive migration or production data change is authorized.

## Trust and access boundaries

- Never infer attendance from a Zoom link click or external meeting data.
- Scope every record and query to the user's academy and role.
- A Supervisor may perform operational actions but must not receive money fields.
- Zoom links and student-identifying information are sensitive; do not expose them in unrelated views or logs.
- Use the existing session audit and notification records where present; do not claim historical events that were never recorded.

See `FILE_MAP.md` for concrete paths and the phase specs for full contracts.
