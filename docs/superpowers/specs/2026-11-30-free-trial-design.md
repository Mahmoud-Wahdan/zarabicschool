# Free Trial Lesson Workflow — Design

## Intent

Give each eligible new student one auditable free-trial opportunity, let the student or authorized Guardian request a preferred time, and let Admin/Supervisor arrange and review a lesson without creating paid credits or an invoice. The workflow serves prospective and newly registered families while preserving the existing scheduling, reporting, authorization and payroll boundaries.

## Goals

- Grant one automatic entitlement when an eligible new Student profile is created; do not backfill existing profiles.
- Require an explicit Student or linked, authorized Guardian request before scheduling.
- Let Admin/Supervisor assign the teacher, approve duration, set the final time and manage the Zoom link.
- Reuse ordinary Session, SessionStudent and Report behavior; retain per-student attendance and teacher evidence.
- Record cancellations, reschedules, review decisions, exceptions, no-show decisions and confirmed paid conversion.
- Reuse the existing notification-job and WhatsApp provider path where supported.
- Support Arabic RTL and English LTR with role-safe responsive interfaces.

## Non-goals

- No OTP, authentication redesign, auto-scheduling, Zoom API, attendance inference, account merge/deletion, new teacher incentive, overtime compensation, automatic subscription/invoice, or separate notification system.
- No implementation of the broader Data Integrity phase in this project.
- No backfill or destructive data change.

## Confirmed product rules

The approved rules in `docs/context/BUSINESS_RULES.md` and `DECISIONS.md` are normative: one automatic entitlement per eligible new Student; existing registered/paid Students are not silently given one; additional opportunities require an Admin authorization and reason; cancellation/rescheduling preserves the opportunity; trials do not deduct paid credit or create invoices/subscriptions; teacher reports are evidence and Admin/Supervisor approval is required; conversion follows confirmed payment for the first subscription; public applications require Admin approval before account provisioning.

An absent/no-show report does not automatically grant another opportunity. The Admin/Supervisor records the disposition; granting another opportunity creates a separately auditable entitlement with the Admin's reason. Existing attendance and payroll semantics remain authoritative.

## Policy boundaries and implementation defaults

- "New Student" means a Student profile created through the existing account-provisioning transaction after this feature is deployed. Do not backfill existing Student profiles or automatically grant an opportunity to an already registered user. Public Student/Guardian applications still require Admin approval before account creation.
- A Student may request their own opportunity. A Guardian may request only for a Student linked through the existing Guardian relationship. Do not add a different age gate or account flow.
- Capture one preferred start timestamp and its IANA timezone. Use existing session validation for future times, conflicts and the current 1-720 minute duration bound; Admin/Supervisor selects the final start and duration. Do not add a new scheduling horizon, fixed trial duration, or time-window policy.
- A reviewed `STUDENT_ABSENT` outcome enters an explicit staff-disposition state. Staff must either close that opportunity or create a separate Admin-authorized opportunity with a reason; the system does not decide whether a no-show merits another chance.
- The source rule does not specify another trial's maximum count, so do not impose an arbitrary cap. Each additional entitlement requires an Admin action and reason and remains visible in history.

## Existing architecture

- New Student profiles are provisioned through `app/api/admin/profiles/route.ts` or the existing public Application approval/provisioning flow.
- Admin/Supervisor create and update sessions through `app/api/sessions/route.ts` and `app/api/sessions/[id]/route.ts`; scheduling uses participant/conflict helpers and paid credit reservations.
- A `SessionStudent` is the per-student roster and attendance boundary. Teachers submit one `SESSION_COMPLETION_REPORT` per student.
- Admin/Supervisor review at `app/api/reports/[id]/review/route.ts` writes attendance and calls `lib/reports/settlement-seam.ts` transactionally. Attended paid reports deduct a reservation/credit and use the existing duration-based teacher payroll; absent reports release a reservation and do not earn payroll under current semantics.
- Invoice confirmation is authoritative in the shared payment settlement path, not invoice creation or a pending checkout.
- Existing messages and notification jobs support localized application communications; verify event support before adding any event.

## Approaches considered

1. **Dedicated additive trial records linked to existing sessions (selected).** Keep entitlement/request/decision history in a small trial domain, associate a trial occurrence with its normal SessionStudent, and make settlement skip only the paid-credit side for that student. This makes eligibility and duplicate prevention explicit while reusing schedules, reports, attendance, Zoom and payroll.
2. **Use Subscription/SessionReservation as a free credit.** Rejected because trial use would enter paid-credit accounting and could accidentally create a deduction or subscription.
3. **Store trial state in Application JSON or as session notes.** Rejected because it cannot reliably enforce one entitlement, concurrent requests, per-student attendance or an auditable conversion.

## Proposed lifecycle and records

Use additive, restrictive-relational Prisma records: `TrialEntitlement`, `TrialBookingRequest`, `TrialSession`, `TrialEvent` and `TrialConversion`. Their exact fields, state enums and database constraints are specified in `docs/superpowers/plans/2026-11-30-free-trial-implementation.md`.

- An entitlement record represents one opportunity and records whether it was automatic or Admin-authorized, its Student/academy, creator and required exception reason. A database uniqueness constraint protects the single automatic opportunity per Student.
- Booking-request records preserve each preferred time/timezone and request/review decision. Only one request may be open for an entitlement at a time; application-level transactional checks plus a database uniqueness backstop prevent concurrent duplicates.
- Trial-session association records link an entitlement to a `SessionStudent`, retaining cancelled occurrence history while allowing the same entitlement to be rescheduled or rebooked after cancellation.
- Audited lifecycle events preserve actor, decision, reason, timestamp and relevant record identifiers. Do not copy sensitive contact, credentials or Zoom URLs into event payloads.
- A conversion record links a Student's eligible trial history to the invoice that is first authoritatively confirmed as paid. Unique Student/invoice constraints and the payment transaction prevent duplicate conversion records.

Lifecycle:

1. A Student profile creation transaction grants one automatic opportunity when eligible. A repeated provisioning attempt cannot create a second automatic grant.
2. Student/Guardian submits one explicit preferred-time request. Authorization is checked against the Student and Guardian relationship, academy and current entitlement.
3. Admin/Supervisor reviews the request and creates or updates the normal session with the trial Student roster association. The trial Student receives no `SessionReservation`; any other paid roster members retain normal reservations.
4. Rescheduling retains the trial association. Cancellation releases paid reservations as today, records the cancelled trial occurrence and returns the entitlement to requestable state; no opportunity is consumed.
5. Teacher submits the existing per-student report. Admin/Supervisor review is explicit. Attended approval uses the existing duration/rate payroll rule but skips paid-credit deduction for the trial Student. An absent outcome requires an explicit staff disposition; an extra opportunity is a new Admin-authorized entitlement with a reason.
6. Only the authoritative first paid-subscription settlement may create conversion tracking. A pending invoice, account creation, trial request, scheduled lesson or report approval is not conversion.

## Security, privacy and migration constraints

- Every read/write is academy-scoped and server-authorized. Student access is self-only; Guardian access requires the existing Guardian-to-Student relationship. Only Admin/Supervisor manage trial decisions; only the assigned Teacher submits the existing report.
- Supervisor responses contain no finance fields. Trial users must not reach paid session settlement through a client-provided flag; the server verifies the database association.
- State transitions and records are written in transactions with retry/idempotency protection. Constraints must prevent duplicate grants, open requests, session links and conversions.
- All schema changes are additive, backwards compatible and use `ON DELETE RESTRICT` where preserving history requires it. No data backfill, reset, production migration or production data access.
- E2E must use an isolated local PostgreSQL database and test provider doubles. Never use `webapp/.env`'s remote Supabase database or live WhatsApp/Paymob.

## Acceptance and verification

- Unit/integration tests cover automatic/extra grants, duplicate and concurrent requests, role and relationship authorization, academy isolation, cancellation/reschedule preservation, private/group roster interactions, trial-vs-paid reservation behavior, attendance/report review, teacher payroll invariants, no-show decisions, payment-confirmed conversion replay, localization and redacted notification payloads.
- Playwright verifies Admin, Supervisor, Teacher, Student and Guardian journeys in Arabic RTL and English LTR at desktop and mobile sizes, including navigation, permissions, forms, error/empty states, Zoom action and report review. Run against the isolated test database only.
- Run focused Jest, TypeScript, relevant ESLint, locale-key parity, `git diff --check`, and the applicable Playwright/axe suites. Record actual results; infrastructure failures remain pending, not passes.

## Open technical implementation choices

- Confirm the current Prisma/PostgreSQL migration conventions and indexes before writing the additive migration.
- Use existing supported WhatsApp event/template only if it can express the exact event; otherwise record the gap and do not send a new live notification.
- Reuse existing role pages/components and add only the screens needed for the request/review actions.
- Do not infer new eligibility, retention, attendance, no-show, or conversion policy beyond the confirmed rules above.
