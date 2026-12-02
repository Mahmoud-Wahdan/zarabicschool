# Business Rules

This is a short index of rules that constrain the takeover. `../CONTEXT.md` and the phase specifications remain canonical.

## Confirmed rules to preserve

- **Roles:** Admin has financial authority. Supervisor is operational and does not receive payroll, invoice amounts, or other money fields. Server-side checks are authoritative.
- **Sessions:** Admin/Supervisor schedule and manage sessions. Teachers submit requests for schedule changes. Session times are stored in UTC and displayed using the viewer's IANA timezone.
- **Zoom:** Admin manually supplies a validated Zoom link. There is no Zoom API or event feed; link clicks are soft evidence only.
- **Reports and attendance:** Teacher reports are per student, including for group sessions. Attendance is explicit and report-based; approval is the existing settlement gate. Do not infer attendance or automatically resolve disagreement.
- **Financial integrity:** ledgers are append-only and money-affecting actions are idempotent and transactional. Existing history must not be rewritten.
- **Family access:** respect the existing guardian/student report visibility and finance-wall rules. A student with a guardian must not gain invoice or price access.
- **Communication:** use existing notification jobs and provider interfaces. A recorded delivery state is not proof of delivery beyond that state.
- **Localization:** site UI locales are Arabic and English. Arabic pages are RTL; English pages are LTR. Keep `messages/ar.json` and `messages/en.json` in key parity.
- **Data and design:** use real application data and existing components/tokens; do not insert mock product data or paste standalone Stitch HTML.

## Approved trial rules (owner directive, 2026-11-30)

The directive supersedes historical D15 only as to trial scope. Implement these rules; do not reopen them or infer extra policies:

1. Each eligible Student receives one automatic entitlement, whether registered before or after feature deployment. Eligibility is per Student, including each eligible child under one Guardian; it does not schedule a session. A Student with a previous paid enrollment/paid lesson or previous trial is not automatically eligible. Zero remaining paid credits alone does not establish eligibility.
2. Student or authorized Guardian explicitly requests booking. Additional opportunities require an Admin authorization and recorded reason. Concurrent duplicate requests are prevented.
3. Customer provides a preferred time; Admin or Supervisor assigns the teacher, decides the approved duration, confirms the final time, manages the Zoom link, and decides whether a no-show merits another opportunity.
4. Preserve entitlement on cancellation/rescheduling; moving one trial must not consume another entitlement. Trial sessions never deduct paid credits and never automatically create an invoice or subscription.
5. Teacher compensation follows existing approved-duration payroll rules. No added incentive or overtime compensation.
6. Teacher submits the existing session report as evidence. Admin or Supervisor approves trial completion. Record the evidence and decision; do not infer attendance or invent an attendance policy.
7. Conversion occurs only after confirmed payment for the first subscription. Public pre-registration requests require Admin approval before account creation; do not create duplicate accounts for registered users.
8. Preserve trial history, attendance outcomes, exceptions and administrative decisions. No automatic account merge/deletion. OTP is deferred.
9. Reuse existing WhatsApp notification jobs and locale preference where an existing notification event fits; do not send a live message in tests or create duplicate notification infrastructure.

### Public application identity rules (owner directive, 2026-12-01)

- Public applicants may request a trial without an automatic paid Student account.
- Existing accounts must not be duplicated.
- Public Applications must not be linked to existing accounts without verified identity or authorized staff review.
- Existing Guardians may request trials for new children.
- Duplicate active trial requests for the same Student are blocked.
- Public submissions must not overwrite existing user information.
- Conflicting phone/email identities are marked for staff review, not inferred or merged.

## Other approved dashboard rules (owner directive)

- Low-credit alert threshold: two or fewer remaining paid credits.
- Overdue invoice: unpaid after its due date; do not apply this unless a due date is present and computed by an existing approved rule.
- Teacher report drafts auto-save server-side and recover across devices. Protect ownership and privacy; drafts are not submitted reports.

## Approved teacher payroll safeguards (owner directive, 2026-11-30)

- Report approval remains mandatory before earnings are credited; approval, attendance, student settlement, teacher credit and settlement markers remain in one atomic transaction.
- Resolve each session's hourly rate at its scheduled start. An applicable teacher custom rate takes precedence; otherwise use the applicable academy default rate.
- The Admin must configure the initial academy default amount, currency and effective date. The Admin may explicitly backdate it to cover unpaid sessions; this never recalculates already approved earnings or payouts.
- Custom/default policy changes and default-rate changes are effective-dated history. Returning a teacher to the default is an explicit new policy event; it must not reactivate an older custom rate.
- Preserve existing custom-rate rows, approved earnings and payouts. Store rate snapshots as integer minor units and display/enter major units (EGP 100.00 = 10000 piastres).
- Never use zero or invent compensation. Without a rate that applies at the session start, the transaction fails with an actionable configuration error and leaves the submitted report retryable.
- Prevent duplicate credits (one per session), do not credit unapproved reports, and preserve academy isolation and server-side Admin authorization.
- Supervisors receive no financial amount or settings access; a missing-rate approval error only asks them to request Admin intervention.
- No extra incentives or overtime compensation. The same resolver applies to future trial sessions through the existing report-settlement path.

Implementation remains gated on applying the additive migration to each deployment database and an Admin configuring the academy's initial amount, currency, and effective date. Do not invent a rate or recalculate approved earnings; apply an explicit historical effective date only to cover unpaid sessions.

Existing registered Student profiles are eligible under the same per-Student paid/trial-history checks as new profiles; registration date is not an exclusion. Materialize the automatic entitlement idempotently the first time an eligible Student is surfaced or requests a trial, rather than bulk-writing existing rows through a migration. This does not change public Application identity handling: phone/email may be household-shared and are not identity proof. Do not infer identity, automatically reuse, merge, delete, or duplicate accounts; unresolved public-application conflicts remain for authorized staff review. The separate Data Integrity phase remains documentation-only until explicitly authorized after Free Trial verification.

## Explicit exclusions

No OTP, authentication redesign, new teacher incentives, overtime compensation, destructive database migrations, production data changes, deployment or unapproved remote push. No new business rule may be inferred from a mockup, patch, old proposal or current implementation alone.
