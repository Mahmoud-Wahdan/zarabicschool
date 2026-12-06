# Takeover Decisions and Open Questions

## Session reminders and report copy (owner directive, 2026-12-06)

- Send the existing pre-session WhatsApp reminder at T−120 minutes. This supersedes the reminder-timing portion of D4/D28, S-04 and the Free Trial notification plan, which tied the reminder to the configurable join window (default 30 minutes). Treat this as a reminder scheduling change. The join window still controls when joining is allowed, and the separate T+0 start notification still applies.
- Send the assigned teacher's late-start reminder from T+3 minutes after scheduled start. This supersedes the earlier T+5 reminder. Scope is the teacher reminder only. The T+10 Admin escalation and the punctuality metric are separate rules. Use the existing scheduled-session and platform join/host-click checks.
- Remove the monthly report teacher-form hint beneath next-month objectives in Arabic and English. The screenshot and source refer to a student *with* a guardian. The requested change concerns the visible hint. Any change to which report fields either student group can access needs a separate decision.
- Implementation choice (2026-12-06): already-queued reminders are realigned by a reviewed data-only migration (`20261206120000_session_reminder_two_hours`) rather than permanent worker code. It only moves never-attempted PENDING reminders of future SCHEDULED sessions earlier. Applying it to any shared or production database requires owner authorization.
- The session report label `أحداث تشغيلية` / `Operational events` is present in the source and is appropriate for documenting operational incidents. A different label or input design has not been requested explicitly. Events remain evidence for staff review.

## Decisions recorded for this takeover

| ID | Status | Decision |
|---|---|---|
| TD-01 | Confirmed scope | The 2026-11-30 project directive includes a free-trial lesson workflow, trial completion/attendance, management and conversion tracking. This supersedes historical D15 only as to whether trials are in scope. |
| TD-02 | Confirmed constraint | Do not implement OTP, redesign authentication, add teacher incentives, or pay overtime compensation. |
| TD-03 | Confirmed constraint | Do not make destructive migrations, alter production data, deploy, use Codex, delegate to Antigravity, or push remotely without approval. |
| TD-04 | Confirmed approach | Reuse the current app architecture and components; no parallel rewrite or new dependency without approval. |
| TD-05 | Confirmed process | Local implementation and testing are explicitly authorized for the approved SUP-01 and Free Trial work. Tests must use an isolated non-production database; production data, deployment and remote push remain prohibited. |
| TD-06 | Confirmed workspace | Continue in `G:\programming\zarabicschool` on its existing `remove_overTime_addsomeFetueres` branch. Do not create another worktree. |
| TD-07 | Confirmed testing | SUP-01 is accepted as `IMPLEMENTED — AVAILABLE CHECKS PASSED — E2E VERIFICATION PENDING`; resolve the test infrastructure gap without using the configured Supabase database. |
| TD-PAY-01 | Approved policy | Teacher earnings remain gated by report approval and are settled in the existing atomic transaction; never pay an unapproved report. |
| TD-PAY-02 | Approved rate precedence | At session scheduled start, an applicable teacher custom rate takes precedence; otherwise use the applicable effective-dated academy default. Missing both blocks settlement without zero/invented compensation. |
| TD-PAY-03 | Approved historical behavior | Add explicit effective-dated custom/default policy history; returning to default is a new event and cannot reactivate older custom rates. Preserve all existing rates, approved earnings and payouts; never recalculate posted earnings. |
| TD-PAY-04 | Approved rate configuration | Admin configures initial default amount, currency and effective date (including deliberate historical coverage of unpaid sessions); no arbitrary seed amount. UI uses major units and DB uses minor units (EGP 100.00 = 10000). |
| TD-PAY-05 | Approved integrity/access | One session credit maximum, same academy scope and server-side Admin authorization. Supervisors receive no financial values/settings and only a non-financial Admin-intervention message. No new incentives/overtime. |
| TD-PAY-06 | Active scope | Payroll safeguard implementation is active; Free Trial and Data Integrity work pause until this phase is verified. No production DB access, migration, push or deployment is authorized by this directive. |
| TD-PAY-07 | Implementation | Admin payroll settings show effective-dated default/custom history and the current applicable source. Missing defaults are linked from the Admin dashboard; report-review errors link Admins to settings and give Supervisors non-financial intervention guidance. |
| TD-PAY-08 | Deployment prerequisite | The additive migration must be applied before releasing application code, then an Admin must configure the initial default. Development did not apply the migration or use production data. |

## Approved trial decisions (owner directive, 2026-11-30)

| ID | Confirmed rule |
|---|---|---|
| TD-TR-01 | One automatic entitlement per eligible Student, whether existing or new; prior paid enrollment/paid lessons or previous trials exclude automatic eligibility; entitlement belongs to each Student. |
| TD-TR-02 | Explicit student/authorized Guardian request; no auto-scheduling; Admin grants any additional opportunity with a reason; concurrent duplicates prevented. |
| TD-TR-03 | Customer proposes time; Admin/Supervisor assigns teacher, duration, final schedule and Zoom; cancellation/reschedule preserves entitlement; no-show retry is an Admin decision. |
| TD-TR-04 | No paid credit deduction, invoice or subscription from a trial. Existing approved-duration payroll rules apply; no new incentive/overtime. |
| TD-TR-05 | Teacher report is evidence; Admin/Supervisor approves trial completion. Record explicit decision; never infer attendance from Zoom. |
| TD-TR-06 | Conversion only after confirmed first subscription payment. Reuse existing billing/enrollment and prevent duplicate conversion. |
| TD-TR-07 | Public requests are not accounts: create an account only after Admin approval. Existing registered users are reused, never duplicated. |
| TD-TR-08 | Preserve trial, attendance, exception and administrative history. No auto-merge/deletion. OTP remains deferred. Reuse existing notification infrastructure. |

## Historical provisioning identity blocker (superseded for registered Students, 2026-12-01)

The original concern remains valid only for linking a public Application to an existing account. It does not block applying eligibility to an already persisted Student identity. The 2026-12-01 owner directive includes existing eligible Students and supersedes the earlier restriction against their entitlement; public Application phone/email matching still cannot establish identity.

## Public trial identity resolution (2026-12-01)

| Rule | Decision |
|---|---|
| Public applicants | May submit a trial request without creating or activating a paid Student account. |
| Existing accounts | Are never duplicated and are never linked from public contact details alone. |
| Verified identity | Account linking requires verified identity or authorized staff review. |
| Existing Guardians | May request trials for new children through the existing Guardian-to-Student relationship. |
| Duplicate requests | Active trial requests for the same Student are blocked. |
| Public data | Public submissions never overwrite existing User information. |
| Identity conflicts | Conflicting phone/email identities are flagged for staff review, not inferred or merged. |
| Privacy | Trial records and staff review remain academy-scoped and role-authorized. |

## Free Trial eligibility scope update (owner directive, 2026-12-01)

- Existing eligible Students are included; do not exclude them because they registered before deployment. An automatic entitlement is per Student and applies only if that Student has no previous paid enrollment/paid lesson or previous trial. A zero paid-credit balance is not evidence of eligibility.
- This supersedes the earlier design/plan defaults that said not to backfill or grant existing profiles. Keep identity rules separate: persisted Student records use their own history; public Applications must still use verified identity or authorized review, never contact-detail inference.
- Implementation ruling: create an eligible existing Student's automatic entitlement idempotently at first authenticated dashboard/request use, protected by the existing one-automatic-entitlement-per-student uniqueness rule. Do not use a bulk data backfill or mutate an existing migration. Cost if wrong: the persisted entitlement is created only when the Student first uses the authenticated workflow, rather than ahead of that use; the Student is not excluded and no mass write is required.

## 2026-12-01 implementation rulings

- Public trial identity: a `VERIFIED_LINKED` application may be approved only as a verified reuse of the named existing Student; account creation must not run. Identity review and approval are serialized by an application row lock. Cost if wrong: concurrent staff review or approval could approve an application against stale identity state.
- Direct Admin trial scheduling: the owner-authorized Admin grant workflow may schedule an existing/reused entitlement directly. Student/Guardian requests remain the normal booking path. Cost if wrong: a session can be scheduled without a pending booking request, but this is explicitly part of the Admin operational grant requirement.
- No-show disposition: the UI hides disposition controls once both the entitlement and TrialSession leave `REVIEW_REQUIRED`. Cost if wrong: stale client state could momentarily show controls; the server's entitlement-status claim remains authoritative.
- Conversion privacy: Supervisor/Admin trial payloads exclude invoice IDs. Cost if wrong: staff lose an identifier they did not need for the operational follow-up UI.
- Database concurrency: teacher overlap and application identity locking require isolated PostgreSQL verification before claiming real-race acceptance. Cost if wrong: unit tests may pass while database-level concurrent schedules or identity transitions differ.

## Permanent implementation and database policies (owner directive, 2026-12-01)

- Backend work alone is not feature completion. All approved workflows require discoverable, functional role UIs. **No Read-Only Admin Management:** Admin interfaces must provide all authorized management actions; Supervisor operations must remain finance-free. Never leave APIs disconnected or visible controls simulated; verify complete workflows and disclose blocked essential integration tests.
- Keep Prisma schema, generated Client, migration SQL and actual structure consistent. Never rewrite applied migrations, weaken constraints, or perform destructive cosmetic schema changes. Preserve payroll foreign keys/indexes and `TrialEvent.eventType` mapped to `event_type`; review new migrations and do not alter production data without explicit authorization.

## Other dashboard decisions already approved

- **Credit warning threshold:** two or fewer remaining paid credits.
- **Overdue invoice:** unpaid past its due date; only surface if a due date is supported by existing approved data/rules.
- **Teacher drafts:** auto-save server-side and recover across devices; keep them separate from submitted reports and enforce teacher ownership.

## Remaining technical questions (not product-policy blockers)
- **Session history gaps:** Confirm which schedule changes and notification delivery states are currently recorded. Do not invent historical audit entries; any new audit schema is an additive migration requiring separate review.
- **Performance target:** No numeric latency or throughput SLA is specified. Measure a baseline and avoid claims without evidence.

Existing unrelated open questions remain in `docs/specs/phase-09-open-questions.md`; this file does not restate them.
