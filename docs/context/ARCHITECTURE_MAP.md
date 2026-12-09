# Architecture Map

## Runtime and data flow

1. Localized pages live in `webapp/app/[locale]/`; shared shell and UI components live in `webapp/app/_components/`.
2. Server-rendered page data and API route handlers use the DAL in `webapp/lib/dal.ts` for role and academy checks. Mutations use existing request validation and same-origin helpers.
3. Domain logic is grouped under `webapp/lib/` (scheduling, credits, reports, attendance, payroll, dashboards, payments, notifications).
4. Prisma models and migrations are under `webapp/prisma/`. PostgreSQL is the source of truth; migrations use the project-approved process and must not be applied to production in this scope.
5. `webapp/lib/worker/` and `webapp/scripts/worker.ts` handle database-polled background work and notification delivery. WhatsApp goes through WAHA (GOWS engine, one `primary` session) behind the existing messaging provider interface (Batch 6, 2026-12-09): the Railway worker reaches WAHA over Railway private networking, Vercel's direct sends (credentials, security notice) over authenticated public HTTPS, and WAHA calls back `POST /api/whatsapp/status` with HMAC-SHA512-signed `message.ack`/`session.status` webhooks. Gateway supervision state lives in `academy_settings` (`whatsapp_gateway_state`).
6. `webapp/messages/ar.json` and `webapp/messages/en.json` supply UI strings through `next-intl`; keep their keys in parity.

## Relevant existing flows

### Scheduled lessons

`POST /api/sessions` and recurrence handlers validate participants and assignments, then use scheduling checks and credit reservation logic. Admin and Supervisor manage sessions; students, guardians and teachers receive role-scoped views. Zoom URLs are manually entered and validated; the platform has no Zoom API.

### Reports and attendance

`POST /api/sessions/[id]/students/[studentId]/report` records a per-student teacher report after the scheduled end. Admin or Supervisor review is handled by `/api/reports/[id]/review`; the existing settlement seam controls attendance and financial ledger effects. Group attendance remains per student. Existing report visibility rules are in `webapp/lib/reports/visibility.ts`.

### Dashboards

Admin and Supervisor share operational data helpers where safe, but Admin-only finance data is separate. Teacher and Student dashboard helpers are under `webapp/lib/dashboard/`; Guardian views are currently assembled per child. Extend these queries and existing UI patterns rather than duplicating session/report concepts.

## Free Trial boundary

The current branch has additive `TrialEntitlement`, `TrialBookingRequest`, `TrialSession`, `TrialEvent` and `TrialConversion` records linked to existing Student, SessionStudent, Report and Invoice records. Trial identity is server-derived from the persisted TrialSession/SessionStudent association. Trial scheduling reuses ordinary sessions and reports, skips paid-credit reservations/deductions only for the verified trial Student, and retains the existing teacher-payroll approval transaction.

Role-scoped APIs and existing dashboard surfaces live under `webapp/app/api/trials/`, `webapp/app/api/admin/trials/`, and `webapp/app/[locale]/{admin,supervisor,student,guardian,teacher}/`. The management page must remain actionable, not read-only. Eligible existing Students use the same paid/trial-history checks as new Students; materialize their automatic entitlement idempotently on first authenticated use, not through a bulk migration.

No schema change should be made solely for this continuation unless a verified missing invariant requires it. Preserve all applied migrations, payroll constraints, and the mapped `TrialEvent.eventType` column.

## Trust and access boundaries

- Never infer attendance from a Zoom link click or external meeting data.
- Scope every record and query to the user's academy and role.
- A Supervisor may perform operational actions but must not receive money fields.
- Zoom links and student-identifying information are sensitive; do not expose them in unrelated views or logs.
- Use the existing session audit and notification records where present; do not claim historical events that were never recorded.

## Tenant isolation and academy policies (Batch 5, 2026-12-09)

- **Application layer:** every route resolves the signed-in user's `academyId` and scopes reads and writes by it; workers run per academy; webhooks derive the academy from the HMAC-verified invoice; uploads are stored under `zarabicschool/{academyId}/…`; in-memory caches are keyed by academy id.
- **Database layer:** `enforce_same_academy()` triggers (migration `20261209100000`) refuse any insert or update whose references point into another academy (SQLSTATE 23514), including join tables without their own `academy_id`. Teacher rate tables use composite `(academy_id, id)` foreign keys; `session_events` has its own trigger.
- **Academy policies** live in `academy_settings` (key/value per academy): time zone, group scheduling switch, group payroll policy, join window, renewal grace, WhatsApp number, branding. The Admin edits them on `/admin/settings` (plus the existing pages for grace, WhatsApp and billing). Financial policies need a password confirmation.

See `FILE_MAP.md` for concrete paths and the phase specs for full contracts.
