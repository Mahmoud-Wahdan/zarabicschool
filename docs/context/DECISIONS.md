# Takeover Decisions and Open Questions

## Group sessions as an academy UI setting (owner, 2026-12-08)

- Restore private and group session support from the pre-removal implementation, including Prisma schema, scheduling, recurring series, rosters, reports, notifications and linked records. Keep the independent B5-01 session history changes and its additive migration.
- Keep `20261208090000_remove_group_sessions` and `20261208110000_private_sessions_only` out of the release. The removal decision and its G1/G2 questions below are historical. Retain the existing `session_students` relationship and historical financial links.
- Give Admin an academy-scoped **Show group scheduling options** toggle in Accounts (`/[locale]/admin/users`). Persist the boolean in the existing `academy_settings` table. The read path uses the signed-in academy and the write is Admin-only. This setting controls the UI, with existing session APIs and workers retaining group support.
- Release design: default the group option to off for ZarabicSchool. With the toggle off, staff creation forms offer private scheduling. Existing group sessions remain visible and operational so staff, teachers and families can manage or attend booked lessons and access reports. Turning it on restores the existing group scheduling and enrollment controls.
- Status: `docs/batch5-group-scheduling.patch` contains the release split and Accounts toggle. Git verified it against the active checkout, and TypeScript source and translation syntax checks passed on a temporary copy. The patch is pending application in the active checkout. Prisma Client generation and full type checking remain unverified because the local environment ran out of resources during generation.

## Batch 5 owner decisions (approved 2026-12-08)

Source: "Batch 5 Final Owner Approval & Execution Directive" (owner, 2026-12-08). It replaces the pending requests drafted in Phase 0. Matched by meaning: the owner's Q1–Q17 have the same meaning as the Phase 0 requests; Q18–Q20 are new. Where the owner chose differently from the Phase 0 recommendation, the last column says so.

| # | Subject | Approved decision | Differs from recommendation |
|---|---|---|---|
| Q1 | Makeup pay | Teacher present + student absent: teacher paid for the original after report approval; the lesson is not consumed and its reservation is carried to the makeup. A makeup with the **same** teacher generates no further pay. The carried lesson is consumed once on successful delivery. Original and makeup are linked by an auditable entitlement relationship; no duplicate pay or deduction across the whole pair. | — |
| Q2 | Exceptional makeup | Another teacher delivers the makeup: that teacher is paid normally (academy bears the cost), no extra charge to the student, original teacher keeps valid pay. Student misses the makeup again, or the makeup window expires: no automatic deduction or pay; Admin review; records and reservation preserved. | Yes: a second absence is **not** consumed automatically. |
| Q3 | Auto-MISSED | Immediate: at the next worker run after scheduled end, a session with no join click by teacher or student, no submitted report, not terminal, not rescheduled or cancelled becomes MISSED. Reversible by authorized correction. The teacher may still report within the original 7-day window; a report on an auto-MISSED session goes through an atomic, audited reconciliation. Both absent: no pay, no consumption, reservation kept, operational queue. | Yes: immediate, not after the report window. |
| Q4 | History | Admin has full authority inside the academy; corrections are new events (actor, time, before, after, reason); append-only; no cross-academy access; Supervisor sees no restricted money. | — |
| Q5 | Reschedule window | One **calendar month** from the original scheduled date, academy timezone, month-end and DST safe; repeats don't extend; no count limit; Admin override with mandatory reason, Supervisor none; reservation kept, no extra deduction, reminders realigned. Sessions without a reliable original date: no invented data; any retroactive policy needs approval. | — |
| Q6 | Reopening | Admin and Supervisor may reopen an eligible report for 7 more days, recording who, when, why and the new deadline. Re-approval never repeats settlement; a changed financial outcome goes through the existing adjustment workflow. | — |
| Q7 | Missing-report digest | **11:00 PM** teacher timezone, one consolidated reminder per teacher per local date, only when obligations remain. Replaces the digest 30 min after the last session and the proposed 12:00 PM. Per-session report reminders, T−120, T+3, T+10 and the daily schedule reminder unchanged. | Yes: 11:00 PM. |
| Q8 | Low credit | Notify guardian or self-paying student once per episode when **available bookable** credits fall to ≤ 2; re-arm when a top-up raises them above 2; tenant-scoped; no duplicate jobs. | — |
| Q9 | Payment links | Expire after 7 days; authorized replacement links for eligible unpaid invoices. A valid Paymob payment after expiry is verified, recorded, settled once, credited once, flagged to Admin, evidence kept. A second payment for an already settled invoice grants nothing and is surfaced for reconciliation. No automatic refunds. Read Paymob docs first. | — |
| Q10 | Credit expiry | Pay-per-session never expires; monthly/annual plans keep the existing disclosed expiry; source preserved; no double counting; no new rollover/refund rules. | — |
| Q11 | Permissions | Supervisor: review/approve/reject Student and Guardian applications; review and recommend on Teacher applications; operational duties. Admin: final teacher hiring, compensation, financial administration and adjustments, full academy financial visibility. Teacher: own earnings. Guardian/self-paying student: own invoices, payments, packages. Supervisor: no money. Server-side everywhere. | — |
| Q12 | Next.js | Read the actual advisory and docs; smallest compatible supported upgrade that fixes it; document advisory, versions and reason. | — |
| Q13 | Auth | Idle: Admin 30 min, Supervisor 60 min, server-side, passive polling excluded. Remember Me 30 days unchanged; revocation and sign-out-all kept. Step-up: password confirmation valid **5 minutes**, scoped to user and session, invalidated on logout, revocation and security changes. Log auth, security, privilege and sensitive-operation events; never secrets. | Yes: 5 min. |
| Q14 | Autosave → Report History | **Autosave removed from Batch 5** (no drafts table, endpoints, sync or timers; not reintroduced without a new decision). B5-21 becomes Report Lifecycle and Version History for session and monthly reports: submitted content versions, corrections, rejection + reason, approval, reopening + reason, resubmission, re-approval; no keystrokes; never creates settlement. | Yes: scope replaced. |
| Q15 | Earnings inquiries | Teacher opens from an earnings entry (teacher, session, entry, content, status, timestamps); Admin reviews, responds, closes; history kept; Supervisor no access; never changes earnings or triggers settlement. | — |
| Q16 | Cutover | New financial rules apply forward only; no rewriting, reversing or recalculating settled history; old **unsettled** cases are categorized and brought to the owner before any change. | — |
| Q17 | Isolated DB | Allowed: the disposable local PostgreSQL after confirming isolation and the effective URL; targeted financial-integrity invariants only (double deduction, double pay, concurrent overspend, idempotent settlement); no full suites, production data or destructive resets. | — |
| Q18 | Graphify | Generate and use a repository graph; exclude secrets, `.env`, dumps and dependencies; no source changes to configure it. | new |
| Q19 | Gitleaks | Deferred; not installed; never claim a Gitleaks scan. | new |
| Q20 | Execution | Hybrid: native for simple work; independent subagent review for credits, pay, makeup, payments, concurrency, tenant isolation, auth, financial permissions, migrations and group-session removal. | new |

### Historical group removal decision (superseded by the academy UI setting)

Source: "Batch 5 Consolidated Continuation Directive" §3. Every educational session is private: exactly one teacher and exactly one student (paid, trial, makeup, replacement, rescheduled, recurring). Group sessions are removed from the business model, the application and the database, **history included**. A guardian manages several children through independent private sessions; a teacher teaches many students through separate private sessions; bulk scheduling creates independent private sessions.

- Approved: preparing the destructive removal migration and testing it on the disposable local database with synthetic rows. **Not approved:** applying it to shared, staging or production databases (owner runs it).
- The removal is a specific exception to the educational-record preservation rule. It is not authority to delete unrelated financial records, rewrite settled private payroll, change balances or bypass append-only protections. Group sessions tied to money stop the migration; reconciliation is an owner decision (`docs/specs/group-session-removal-runbook.md` step 2).
- Expanded Q17: the isolated database may also verify session-history append-only/tenant/actor rules, exactly-one-teacher/student enforcement, participant concurrency, the group-removal migration and FK integrity, besides the financial invariants.
- Session-history integrity corrections approved (§4): actor academy and role checked in the database, fail-closed history writes (no "table not applied" skip; release applies migrations first), explicit field allowlists and a Supervisor serializer built field by field.

**Superseded (2026-12-08, earlier the same day):** "private sessions only for new operations; historical group records preserved unchanged; destructive schema removal needs a separate proposal", the plan to stop or end historical group recurrence series, and the open question whether to end them (status COMPLETED). Also supersedes D18 (group enrollment), S-07 roster removal and the 2026-10-14 per-student scope of outage-request approval.

Implementation choices made under this decision (recorded for review, not new business rules):
- The Admin "Enrollments" page and `/api/admin/enrollments` are removed: their only actions were adding a student to an existing session and removing one from a group, which a one-student session can never use. A session's student is chosen when it is created.
- Approving an outage/absence request marks the original MISSED and creates the replacement for that session's one student (the replacement must name that student).
- Public copy (landing, FAQ, About, Terms) now says one-to-one only. The About and Terms wording changed; the owner may want legal review of that text.

### Conflicts resolved by these decisions

- CONTEXT §143 (student absence: no financial entry): superseded for the teacher by Q1, forward only (Q16).
- 2026-12-06 ruling "missed sessions are not automated" and TD-TR-05: superseded by Q3.
- Batch 4 digest timing: superseded by Q7.
- BUSINESS_RULES "teacher report drafts auto-save": superseded by Q14.
- DI plan gates ("after Free Trial verification", "full regression suites"): superseded; DI authorized now with targeted tests only (Q17).
- CONTEXT §4 "Admin provisions all accounts": Supervisors may provision Student/Guardian accounts through application approval (Q11).
- D18 / S-07 group enrollment and roster removal: superseded by the complete removal of group sessions.
- Session-history "skip until the migration is applied" compatibility: superseded by fail-closed writes (§4.5).

### Historical owner questions from the group removal (closed for this release)

- **G1 — Schema shape (recommendation: keep the one-row junction).** Today `session_students` stays as a strict one-to-one child (unique `session_id`, deferred exactly-one trigger). Alternative: move `student_id` and attendance onto `sessions` and drop the junction; that touches about 72 files and the trial chain (`trial_sessions.session_student_id`). Integrity is already enforced in the database either way.
- **G2 — Group sessions tied to money (only if the inventory finds any).** Recommendation: runbook option A — detach the ledger rows' session/report link in one audited script with a temporary bypass of the append-only trigger; balances and teacher earnings unchanged. Needs explicit approval of that bypass.

## OpenWA event-bridge recovery (owner approval, 2026-12-08)

Record: [openwa-event-bridge-recovery.md](../specs/openwa-event-bridge-recovery.md).

- Approved: items a–d of the 2026-12-08 proposal, implemented on the 0.36.0 clone. They reuse the existing reconnect (no new loop), keep credentials, raise no timeout, never force `eventsAttached`, and keep auth failure, 403, 440 and unlink terminal.
- Implementation choice: the bridge failure is reported as a disconnect (the crashed-browser path), not as a retryable `onError`. Without this change, a parked `onError` is applied unconditionally once a reconnect's init resolves, so the disconnect path is the one route through which the existing reconnect actually retries it.
- Implementation choice: the whatsapp-web.js patcher upgrades a tree carrying the previous three-edit patch, so a developer tree with the old patch is not refused. The Docker build patches a pristine tree and is unaffected.
- *Owner question:* sessions keep the default `maxReconnectAttempts` (unlimited), so a bridge fault that never clears relaunches Chromium indefinitely at the capped backoff, with the existing reconnect-loop alerts. Should the ZarabicSchool sessions set a cap (for example 10, after which the session is FAILED and needs a manual restart)? This is a per-session config change and was not made.

## Session reminders and report copy (owner directive, 2026-12-06)

- Send the existing pre-session WhatsApp reminder at T−120 minutes. This supersedes the reminder-timing portion of D4/D28, S-04 and the Free Trial notification plan, which tied the reminder to the configurable join window (default 30 minutes). Treat this as a reminder scheduling change. The join window still controls when joining is allowed, and the separate T+0 start notification still applies.
- Send the assigned teacher's late-start reminder from T+3 minutes after scheduled start. This supersedes the earlier T+5 reminder. Scope is the teacher reminder only. The T+10 Admin escalation and the punctuality metric are separate rules. Use the existing scheduled-session and platform join/host-click checks.
- Remove the monthly report teacher-form hint beneath next-month objectives in Arabic and English. The screenshot and source refer to a student *with* a guardian. The requested change concerns the visible hint. Any change to which report fields either student group can access needs a separate decision.
- Implementation choice (2026-12-06): already-queued reminders are realigned by a reviewed data-only migration (`20261206120000_session_reminder_two_hours`) rather than permanent worker code. It only moves never-attempted PENDING reminders of future SCHEDULED sessions earlier. Applying it to any shared or production database requires owner authorization.
- The session report label `أحداث تشغيلية` / `Operational events` is present in the source and is appropriate for documenting operational incidents. A different label or input design has not been requested explicitly. Events remain evidence for staff review.

## Operational dashboards and WhatsApp copy (owner directive, 2026-12-06)

Implementation rulings for the dashboard/WhatsApp batch. Each is reversible and names the owner question it leaves open.

- **Supervisor and applications (conflict):** the directive lists "pending applications" for the Supervisor, but `/admin/applications` is ADMIN-only in `proxy.ts` and the Supervisor home deliberately omits it. Every visible action must work, so the Supervisor dashboard does not show applications. *Owner question:* should Supervisors review applications? That is a permission change, not a dashboard change.
- **"Free trials awaiting confirmation":** the schema has no family-confirmation step. The Supervisor/Admin trial queue shows requests to schedule (`TrialBookingRequest` PENDING), outcomes to decide (`TrialSession` REVIEW_REQUIRED) and scheduled trials not yet held.
- **Teacher "pending student assessments":** no teacher-facing assessment exists (`SessionEvaluation` is hidden from teachers). The existing missing monthly report item stands in.
- **Teacher money:** `PayrollLedger` only. Balance due = sum of all entries; paid = −DISBURSEMENT; earned = credits + adjustments; "this month" is by posting date (`createdAt`) in the teacher's zone; awaiting approval = the existing estimate. Per currency, never summed across.
- **Student finance wall (conflict):** the 2026-10-31 Student home excluded credit, and CONTEXT §12 hides finance from students with a guardian. The new package/remaining-sessions block and invoices show only when `studentFinanceBlocked` is false. Next class, attendance and objectives show to every student; the guardian sees package status for each child.
- **"Packages approaching exhaustion":** display cut-off `LOW_CREDIT_SESSIONS = 2` sessions or fewer on an ACTIVE package (`lib/dashboard/admin-overview.ts`). No such threshold existed. *Owner question:* confirm the number.
- **WhatsApp failures:** the Admin dashboard counts FAILED jobs from the last 7 days and links to a new read-only list on `/admin/whatsapp#failures` (recipient, phone, kind, reason). Failed jobs are still never re-sent automatically.
- **Message content:** session WhatsApp messages name the people involved. Teacher → students; student → teacher; guardian → only their own children on the roster + teacher; staff → both. Duration is included. Raw Zoom links remain excluded.

## Operational completion rulings (owner directive, 2026-12-06, second batch)

Implementation rulings for "Operational Improvements & Final UI Completion". Each is reversible. Ledger: `.superpowers/sdd/2026-12-06-operational-completion/progress.md`.

- **Earnings period:** session credits count by session date. Admin adjustments have no session, so they count by posting date. *Cost if wrong:* an adjustment for an earlier month appears in the month it was posted.
- **Report digest timing:** 30 minutes after the last session of the day ends, after the existing per-session chain (end, +15, +30). The per-session reminders remain. *Cost if wrong:* a teacher can get a per-session nudge and the digest for the same last session.
- **Session report window:** 7 days counted from `scheduledEnd`. It closes first submissions only; corrections to rejected reports stay open so approval and payroll can finish. *Owner question:* how should staff handle a session whose report window closed with no report? It stays unpaid and unreported until staff act.
- **Monthly report window:** a new report on days 1-7 of the following month only. The current month is no longer accepted. Edits keep the 7-day edit window.
- **Report approval "7-day policy":** no existing deadline or start event was found. The count starts at `submittedAt` and is shown to staff; nothing happens automatically. *Owner question:* what should happen on day 7?
- **Missed sessions (conflict with TD-TR-05):** the owner's definition (end passed, nobody joined) would make the system infer attendance from link clicks, and people can open Zoom directly. The status is not changed automatically. Staff see "Ended without anyone joining" (48 hours, no join click, no report) and decide. *Owner question:* confirm automatic MISSED and its effects on reservations, reports and payroll before automating it.
- **Rescheduling rules (not found):** the requested "original 7-day rule" and "one-month grace allowance" exist in neither the documentation (CONTEXT, specs, phase decisions, plans, prompts) nor the code. The only documented grace is the renewal grace (D96, 3 days), which is unrelated. Nothing was implemented. *Owner question:* define both rules, including who may reschedule, how far ahead, and what the grace applies to (credits, the replacement session date or the request).
- **Rescheduling, existing behavior (audited):** only Admin and Supervisor can change a session's time (`PATCH /api/sessions/[id]`). A teacher only requests a change (`SessionChangeRequest`). Students and guardians use outage/absence requests (`SessionRequest`), and an approved request marks the session MISSED; a replacement session links to it through `replacementForSessionId` and releases its reservations. A time change is refused once a report exists (D88). The teacher overlap check runs in the same transaction. Trial reschedules record `SESSION_RESCHEDULED` and keep the entitlement. Pending notices move by the same offset; already-sent notices are re-sent (new in this batch). Recurring series sessions are individual rows and follow the same path. Package reservations are kept on a time change. Payroll is unaffected until a report is approved.
- **Payment links "7 days":** the WhatsApp link goes to the signed-in invoices page; the provider key lasts 1 hour and is created on click. No 7-day expiry was added. *Owner question:* should the message link itself expire? That needs a signed token.
- **"Ordinary prepaid packages: no expiry":** this matches pay-per-session credits. Monthly and annual plans still expire unused sessions at period end, under the confirmed CONTEXT rule. *Owner question:* confirm that this rule does not cover plans.
- **12-hour Arabic digits:** Arabic times use Latin digits, as in the owner's example `10:30 ص`. Arabic dates without a time keep Arabic-Indic digits. Native `datetime-local` inputs keep the browser's clock format.
- **Identity review (resolves the earlier "owner attention" note):** phone and email are both matched only against accounts with the applicant's role. A phone match no longer depends on the email.
- **Self sign-out everywhere:** this records `SESSIONS_REVOKED` with the user as actor and target. No WhatsApp notice is sent, because the account holder made the request.
- **Admin idle timeout (recommendation only):** a 30-minute idle timeout inside the existing 8-hour cap for Admin and Supervisor. This is not implemented until the owner approves values.
- **Next.js security notice:** `next build` and `next dev` stop once with "known security vulnerability, upgrade Next.js" (16.4.3) and continue on retry. The upgrade (`next upgrade --agent=security`) is a dependency change and was not run. *Owner decision.*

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
