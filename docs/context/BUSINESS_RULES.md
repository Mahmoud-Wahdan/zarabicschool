# Business Rules

This is a short index of rules that constrain the takeover. `../CONTEXT.md` and the phase specifications remain canonical.

## Confirmed rules to preserve

- **Roles:** Admin has financial authority. Supervisor is operational and does not receive payroll, invoice amounts, or other money fields. Server-side checks are authoritative.
- **Sessions:** Admin/Supervisor schedule and manage sessions. Teachers submit requests for schedule changes. Session times are stored in UTC and displayed using the viewer's IANA timezone.
- **Zoom:** Admin manually supplies a validated Zoom link. There is no Zoom API or event feed; link clicks are soft evidence only.
- **Reports and attendance:** Teacher reports are per student, including in group sessions. Attendance is explicit and report-based; approval is the existing settlement gate. Do not infer attendance or automatically resolve disagreement.
- **Session Issues (owner, 2026-12-09):** an optional report field (AR "مشاكل الحصة", EN "Session Issues") where the teacher ticks any of: student joined late, teacher joined late, student internet connection issue, teacher internet connection issue, audio or camera issue, session link issue, other issue — plus optional additional details. No selection is valid. It is evidence for administrative review only and is never used for attendance, student credits, teacher payroll, compensation or any financial calculation. It is separate from the report's Notes field.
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
- ~~Teacher report drafts auto-save server-side and recover across devices.~~ **Superseded 2026-12-08 (Q14):** autosave is out of Batch 5 and is not reintroduced without a new owner decision; Report History replaces it (see Batch 5 rules).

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

## Prepaid model (owner clarification, 2026-12-08)

- ZarabicSchool is a prepaid educational platform. A paid educational service requires an available prepaid entitlement.
- The standard Free Trial entitlement is one free session per eligible Student.
- Registration, authentication, billing and trial access stay available before payment.
- Do not introduce postpaid educational services.

## Batch 5 rules (owner, 2026-12-08)

Decisions Q1–Q20 and their rationale are in [DECISIONS.md](DECISIONS.md).

- **Group sessions are a per-academy feature (final directive D5, 2026-12-09).** Admin-only switch in Academy settings (`/admin/settings`), default OFF for ZarabicSchool, independent per academy. While OFF the backend refuses any new group session, group series or group enrollment (`GROUP_SCHEDULING_DISABLED`), not only the UI. History, reports, attendance, credits and payroll are preserved. Turning it OFF with upcoming group bookings requires the Admin to choose explicitly: keep them as booked (nothing is cancelled, refunded or re-settled), or review them first and cancel/reschedule each through the normal session workflows. It can be turned back ON at any time without a deployment.
- **Separate concepts.** Session schedule, attendance outcome, report lifecycle, lesson reservation, lesson consumption, teacher pay, payment settlement and history are tracked separately.
- **Outcomes (owner, 2026-12-08 evening; supersede the Q1/Q2 outcomes).**
  - Both present: deduct the student's lesson once; pay the teacher once after report approval.
  - Teacher present, student absent: no deduction and no teacher pay. The session stays eligible for a makeup within its original reschedule window. The teacher is paid only when a makeup is actually completed and its report approved. The original and its makeup attempts never pay twice.
  - Makeup taught by another teacher: only the makeup teacher is paid, normally.
  - Teacher absent, student present: no deduction and no teacher pay; the session is MISSED and the student's entitlement is preserved for a makeup.
  - Both absent: automatic MISSED (Q3); no deduction, no pay.
  - Repeated student absence (a makeup missed too): the entitlement stays within the original window; teacher pay stays pending; the deadline is never reset; no penalty or automatic deduction.
- **Group sessions pay (D5).** Attendance and credit deduction stay per student; an absent student never loses a credit. The teacher's pay follows the academy's **group payroll policy**, chosen by its Admin (password-confirmed): (1) pay only when all students attend (**default** = the previous rule: partial attendance goes to the Admin as a manual compensation item), (2) full pay when at least one student attends, (3) pay in proportion to attending students (half-up minor units), (4) manual Admin review of every group session. Nobody attended → no pay under every policy. The policy in force when the group's pay is decided applies; a later change never recalculates a recorded credit. Supervisors never see or set it.
- **Automatic MISSED** happens at the first worker run after scheduled end when nobody opened the join link and no report exists. It is reversible, and the teacher can still report within the original 7 days through an audited reconciliation. Join clicks are evidence, not proof.
- **Rescheduling and makeup window** is one calendar month from the original date (academy timezone, default `Africa/Cairo`). Repeats and makeup attempts never extend it. Admin may override any number of times, each with a reason recorded in history; Supervisor may not. No extra deduction; the reservation is kept. Legacy sessions with no recorded original count from their current start.
- **Makeup window expired.** The unresolved session goes to an Admin/Supervisor review queue: no automatic deduction, no cancelled entitlement, no teacher pay.
- **Protected makeup entitlement (E2).** After a student or teacher absence, the lesson stays reserved for its makeup: it is never free balance, no other booking or series can use it, it moves with each makeup attempt, survives monthly expiry and window expiry, and is deducted once when a qualifying lesson completes.
- **Package expired with a makeup outstanding (E3).** Only an expired package allows an exceptional approval. Admin or Supervisor approves with a reason (audited), and the reserved entitlement moves to the makeup. A short balance on an active package is not a reason. No free credit and no implicit negative balance.
- **Free Trials (E1)** follow automatic MISSED like other sessions, through the trial's own state machine and management review, without paid credit or payroll.
- **Reports.** A first submission is allowed within 7 days of the session. When it expires and both attended, staff (Admin, or Supervisor without the usual 7-day limit) confirm attendance: the student's lesson is deducted and teacher pay stays pending. The teacher may request reopening; Admin or Supervisor approves for 7 more days. Approving the late report pays the teacher once and never deducts again. Re-approval never repeats settlement. Report history is kept. There is no autosave.
- **Attendance corrections** (Admin or Supervisor, also after approval) record previous and new state, actor, time and reason in session history. A student corrected to absent gets the lesson back; corrected to present is deducted once. Additional teacher pay is posted now and appears in the next payroll; paid history is never changed. A correction that means the teacher was overpaid creates an Admin reconciliation item; nothing is deducted automatically.
- **Missing-report digest** at 11:00 PM in the **academy's configured time zone** (the Admin's academy time zone, D6), once per teacher per academy-local date, only when something is missing. Session times inside the message stay in the teacher's own zone. The other notifications are unchanged (daily schedule at the teacher's local midnight, sent before 08:00; T-120; T+3; T+10; low credit; trial; payment). The "12:00 PM daily reminder" named in later directives is the R21 proposal that Q7 replaced; no noon message has ever been implemented, and none was removed.
- **Low credit:** one notice per episode when available bookable credits fall to two or fewer; re-arms after a top-up above two.
- **Payment links** expire after 7 days; authorized users can issue a replacement. A valid late provider payment is still recorded, settled and credited once.
- **Forward only.** New financial rules never rewrite settled pay or consumed credits. Old unsettled cases go to the owner first.
- **Access.** Supervisors approve or reject Student/Guardian applications and recommend on Teacher applications; Admin hires teachers and owns all money. Admin sessions idle out after 30 minutes and Supervisor sessions after 60. Sensitive operations need password confirmation within the last 5 minutes.

- **Multi-tenant principle (final directive, 2026-12-09).** Every academy has its own settings and policies; configurable policies are never hardcoded globally; settings changes never alter settled financial records. Tenant isolation is enforced in the application **and** in the database (same-academy triggers on every tenant reference).
- **Password confirmation (step-up, D2).** A password confirmed within the last 5 minutes (bound to the sign-in, revoked by sign-out, revocation or password change, rate-limited, logged) is required server-side for: manual payroll adjustments, reversals and teacher disbursements; manual invoice payment confirmation; payment proof decisions; refunds; invoice (package) creation; subscription creation and cancellation; package pricing; payment configuration (Paymob plan link, pay-per-session settings); teacher rates; exchange rates; privileged account (role) creation; account disabling; administrative password resets; academy WhatsApp number; renewal grace period; group payroll policy. Ordinary operational workflows never ask for it. Idle sign-outs are not written to the security log.

## Operational rules (owner directive, 2026-12-06)

- **Teacher earnings by session date.** "Today" and "this month" count a session credit on the day the session was held (`session.scheduledStart`, teacher's zone). The approval date does not matter. Admin adjustments count on the day they were posted. Payouts are never earnings. Credits still need report approval and are limited to one per session. Currencies are never added together.
- **WhatsApp schedule.** Daily digest at the teacher's local midnight (existing, sent before 08:00). Session reminder at T-120. Teacher late nudge at T+3. Admin escalation at T+10. A consolidated report reminder 30 minutes after the teacher's last session of the local day lists every missing session report still inside the 7-day window, with student, subject, time and a link. It is composed at send time, deferred if the last session moved later, and skipped when nothing is missing. Messages are AR/EN in the recipient's zone, never carry a raw Zoom link, and are deduplicated by key.
- **Rescheduling and notices.** Pending reminder and start jobs move with the session. A notice already sent for the old time is sent again for the new time. Cancellation cancels pending jobs.
- **12-hour times.** Every user-facing time uses the 12-hour clock: `03:30 PM` in English, `03:30 م` in Arabic with Latin digits. Storage, ISO values and calculations stay UTC.
- **Lifecycle windows.** See [EXPIRATION_RULES.md](EXPIRATION_RULES.md). First submission of a session report is open for 7 days after the scheduled end (corrections to rejected reports stay open). A new monthly report can be submitted on days 1-7 of the following month. Reports waiting for review more than 7 days are flagged to staff, never decided automatically.
- **Identity across roles.** One person may hold several roles, for example a teacher who is also a guardian, with the same phone or email. Application identity review compares only accounts with the applicant's role. It flags for staff and never links or merges. Duplicate applications (same details within the recent window) and Free Trial eligibility (per-Student history) are separate checks. Structural multi-role accounts are deferred to the SaaS phase.
- **Sessions and security.** Durations are unchanged (8 h; 30 days with Remember me for Teacher, Student and Guardian; never extended for Admin, Supervisor or a forced password change). Any user can sign out of all devices from `/account`, which bumps `sessionVersion` and records `SESSIONS_REVOKED`.

## Explicit exclusions

No OTP, authentication redesign, new teacher incentives, overtime compensation, destructive database migrations, production data changes, deployment or unapproved remote push. No new business rule may be inferred from a mockup, patch, old proposal or current implementation alone.
