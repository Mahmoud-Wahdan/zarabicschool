# Takeover Decisions and Open Questions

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
| TD-TR-01 | One automatic entitlement per eligible new student; existing paid students excluded; entitlement belongs to each student. |
| TD-TR-02 | Explicit student/authorized Guardian request; no auto-scheduling; Admin grants any additional opportunity with a reason; concurrent duplicates prevented. |
| TD-TR-03 | Customer proposes time; Admin/Supervisor assigns teacher, duration, final schedule and Zoom; cancellation/reschedule preserves entitlement; no-show retry is an Admin decision. |
| TD-TR-04 | No paid credit deduction, invoice or subscription from a trial. Existing approved-duration payroll rules apply; no new incentive/overtime. |
| TD-TR-05 | Teacher report is evidence; Admin/Supervisor approves trial completion. Record explicit decision; never infer attendance from Zoom. |
| TD-TR-06 | Conversion only after confirmed first subscription payment. Reuse existing billing/enrollment and prevent duplicate conversion. |
| TD-TR-07 | Public requests are not accounts: create an account only after Admin approval. Existing registered users are reused, never duplicated. |
| TD-TR-08 | Preserve trial, attendance, exception and administrative history. No auto-merge/deletion. OTP remains deferred. Reuse existing notification infrastructure. |

## Provisioning identity blocker (2026-11-30)

The approved outcome in TD-TR-07 remains binding, but the code has no safe identity-matching policy to implement it. `approveApplication` creates a Student after username checks; `User.email` and `User.phone` are nullable and non-unique, and contact details may be shared within a family. No approved rule identifies which evidence establishes that an application belongs to an existing Student. Do not infer identity or automatically reuse, merge or delete accounts. Hold automatic-entitlement integration into account-creation paths until a safe identity-resolution rule/flow is defined. Evidence and scope are recorded in `.superpowers/sdd/2026-11-30-free-trial-implementation/task-1-report.md`.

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

## Other dashboard decisions already approved

- **Credit warning threshold:** two or fewer remaining paid credits.
- **Overdue invoice:** unpaid past its due date; only surface if a due date is supported by existing approved data/rules.
- **Teacher drafts:** auto-save server-side and recover across devices; keep them separate from submitted reports and enforce teacher ownership.

## Remaining technical questions (not product-policy blockers)
- **Session history gaps:** Confirm which schedule changes and notification delivery states are currently recorded. Do not invent historical audit entries; any new audit schema is an additive migration requiring separate review.
- **Performance target:** No numeric latency or throughput SLA is specified. Measure a baseline and avoid claims without evidence.

Existing unrelated open questions remain in `docs/specs/phase-09-open-questions.md`; this file does not restate them.
