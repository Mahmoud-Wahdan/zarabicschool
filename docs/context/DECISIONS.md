# Takeover Decisions and Open Questions

## Teacher My Schedule redesign (owner, 2026-12-09) — approved, final

Spec: [2026-12-09-teacher-my-schedule-design.md](../superpowers/specs/2026-12-09-teacher-my-schedule-design.md).
Supersedes earlier schedule-organization requirements where they conflict. My Schedule shows only Today's and
Tomorrow's classes by default, with Date/Student filters and Reset; the all-sessions list is removed from the page (no
data deleted). Each card's View opens the student's session history with this teacher (server-scoped: 404 otherwise;
only that student's roster row). Display/navigation only — no attendance, payroll, credit, expiry, rescheduling or
compensation change; group sessions not reintroduced; no migration.

## Session Issues in the session report (owner, 2026-12-09) — approved

- Rename "Operational events" / "أحداث تشغيلية" to **Session Issues / مشاكل الحصة**; the raw JSON input is removed. Teachers tick
  checkboxes with stable ids (`STUDENT_LATE`, `TEACHER_LATE`, `STUDENT_CONNECTION`, `TEACHER_CONNECTION`, `AUDIO_VIDEO`,
  `SESSION_LINK`, `OTHER`) and may add details (≤ 1000 characters).
- Storage unchanged: the existing `reports.operational_events` JSON column holds `{ issues, details }`; no migration.
  Older reports' free-form keys are shown read-only ("Recorded earlier") and preserved on resubmission. Unchecking
  everything clears the stored value.
- Labels follow the report language in the form (ar, en, fr, de, tr) and the reviewer's UI language in the review queue.
  The fr/de/tr wording was translated by the agent — *owner review requested*.
- Evidence only (BUSINESS_RULES); no attendance, credit, payroll or money code reads the field (verified by search).

## Batch 6 — Replace OpenWA with WAHA GOWS (owner, 2026-12-09) — approved

Spec: [2026-12-09-batch-6-waha-design.md](../superpowers/specs/2026-12-09-batch-6-waha-design.md); plan:
[2026-12-09-batch-6-waha.md](../superpowers/plans/2026-12-09-batch-6-waha.md). Infrastructure migration only — no
notification business rule changes.

- **D1 Connectivity:** Railway worker → WAHA over Railway private networking; Vercel → WAHA over authenticated public
  HTTPS for the existing direct sends (credentials, account security notice); WAHA → Vercel through HMAC-signed
  webhooks. Temporary passwords are never stored in the queue. WAHA dashboard and Swagger secured; credentials stay
  server-side.
- **D2 Version:** latest stable WAHA is 2026.11.1 (2026-12-02). The installed version, tier, engine, session name and
  API capabilities must be confirmed with `GET /api/server/version` and `GET /api/sessions/primary` before relying on
  version-specific behavior. No automatic WAHA upgrade or redeploy.
- **D3 Storage (owner, 2026-12-09, final):** WAHA uses `WAHA_LOCAL_STORE_BASE_DIR=/app/data/sessions` and
  `WHATSAPP_FILES_FOLDER=/app/data/media`, covered by the existing Railway volume (verify the mount is `/app/data` or a
  parent). No move to `/app/.sessions`; keep the connected `primary` session; never recreate it or force a QR scan.
- **Variable name (owner, 2026-12-09, final):** `WAHA_SESSION=primary` replaces `WAHA_PRIMARY_SESSION`.
- **Acceptance ≠ delivery (owner review, 2026-12-09):** gateway acceptance stores the message id and leaves
  `delivery_status` empty (history: "Accepted by gateway"); `SENT`/`DELIVERED`/`READ`/`FAILED` come only from signed
  WAHA acks. Rows written before Batch 6 keep their stored values.
- **D4 Business rules:** unchanged — schedules, existing cancellation/expiry behavior, T−120 reminders, daily schedule,
  late-start reminder and Admin escalation, rescheduling, report reminders, throttles, AR/EN copy, academy timezone,
  12-hour times, Zoom-link restrictions. No generic expiry, no `EXPIRED` status, no OTP.
- **D5 Recovery:** continuous gateway/session monitoring; native reconnection first; at most 3 session restarts per
  rolling hour with a 5-minute cooldown, persisted across worker restarts; never restart a `STOPPED` session or one
  waiting for QR/passkey; never delete auth data; alert the Admin when manual action is needed; stop automatic sending
  when an account restriction is detected (resumed by an Admin).
- **D6 Alerts:** Admin dashboard warning banner, WhatsApp page status (reason, last working connection, outage and
  recovery times, worker and gateway health), structured logs. No email or new notification infrastructure.
- **D7 Webhooks:** global WAHA webhook env configuration, events `message.ack` and `session.status`, HMAC verified.
- **D8 OpenWA removal:** all OpenWA code, env, UI and backup-session support removed from the app. Local clones,
  patch files, the OpenWA Railway service and obsolete docs are removed only after a verified cutover, from an exact
  inventory, with owner approval. Historical notification rows and provider ids are kept.
- **D9 Worker:** do not stop the worker; protect pending notifications during the transition; audit jobs failed by the
  removed OpenWA configuration and recover only eligible ones confirmed never accepted — no blind resend.
- **Recorded conflict — deferred for later review (owner, 2026-12-09; no change made):** the directive lists "daily reminders at 12:00 PM". The implemented and
  documented rule (BUSINESS_RULES "WhatsApp schedule", S-08/D5) plans the teacher daily schedule at the teacher's local
  midnight (12:00 AM) and never sends it at or after 08:00. Batch 6 preserves the code exactly. *Owner question:* was
  12:00 AM (midnight) meant?

## FINAL DIRECTIVE — Complete and Close Batch 5 (owner, 2026-12-09) — final, supersedes conflicting entries below

- **Product principle:** ZarabicSchool is a configurable multi-tenant SaaS. Per-academy settings, mandatory tenant
  isolation (not only `academy_id` columns or UI filters), no global hardcoding of configurable policies, and no
  retroactive change to settled financial records when a setting changes. Applied to the Batch 5 scope only.
- **D1 Next.js:** approved — `next@16.4.6` + `eslint-config-next@16.4.6`; no other minor/major upgrade.
- **D2 Step-up (server-enforced, existing 5-minute mechanism):** manual payroll adjustments, payroll reversals, teacher
  disbursements, manual invoice payment confirmation, payment proof approval, refunds, manual student credit
  adjustments, subscription creation and cancellation, package pricing changes, teacher rates, exchange rates, user
  role changes, account disabling, administrative password resets, payment configuration, academy WhatsApp number,
  renewal grace period. Not for ordinary operational workflows. Idle logout stays out of the security log; idle
  timeout unchanged.
- **D3 Dependencies:** fix compatible advisories (cross-spawn, ws, fast-uri, qs, typescript-eslint, other confirmed)
  with patch/minor updates; no `npm audit fix --force`, no Prisma or Jest downgrade, no unsupported overrides;
  unresolved items documented. Kept separate from feature changes. Full-project ESLint must run.
- **D4 Migrations:** the owner runs `prisma migrate deploy`. The agent rechecks status, never edits applied
  migrations, adds new non-destructive migrations for further schema changes (including database-level tenant
  isolation) and completes B5-13 on an isolated PostgreSQL.
- **D5 Group sessions:** kept as a per-academy feature. Admin-only toggle in academy settings, default OFF for
  ZarabicSchool, enforced in UI **and** backend (no new group sessions while off). History preserved. Disabling
  never cancels, deletes, re-credits or re-settles anything; the Admin explicitly chooses what happens to existing
  group bookings (keep them, or cancel/convert through the supported workflows).
  **Group payroll policy (per academy, Admin-selected):** (1) full pay when at least one student attended,
  (2) proportional to attending students, (3) pay only when all attended, (4) manual Admin review. Default = the
  behavior before this decision (3, with partial attendance sent to the Admin as before). Student attendance and
  credit settlement stay per student. Settled payroll is never recalculated.
- **D6 Notifications:** the outstanding-report digest runs at **11:00 PM in the academy's configured timezone**
  (the academy Admin's timezone), not per teacher timezone. All other approved notifications unchanged (daily
  schedule, T-120, T+3, T+10, low credit, trial, payment). No duplicates, 12-hour AM/PM display, never a direct
  Zoom link in WhatsApp.
- **Join links:** existing approved behavior preserved; no new expiry policy.
- **D7 Scope:** B5-01 … B5-35 all in Batch 5.
- **Execution autonomy (Batch 5 only):** non-destructive technical decisions within scope without asking; stop only
  for new business rules, financial policy changes, destructive operations, major architecture changes,
  production migrations, commit/push/deploy.
- **Superseded:** the 2026-12-08 note that the group toggle "controls the UI" only (backend now enforces it);
  Q7's teacher-timezone digest (now academy timezone); the "group removal" items in the 2026-12-09 review.

### Implementation choices under the final directive (2026-12-09, technical, within approved scope)

- **Group payroll policy:** stored per academy in `academy_settings` (`group_payroll_policy`), read inside the settlement transaction when the group's pay is decided (`lib/payroll/group-policy.ts`); attendance correction uses the same decision. A PROPORTIONAL share that rounds to 0 is sent to the Admin instead (a session credit must be > 0). A correction that changes a proportional share never edits the credit: it raises `PAYROLL_RECONCILIATION_REQUIRED` for the Admin.
- **Group switch:** `show_group_scheduling` (existing key) now also guards `POST /api/sessions`, `POST /api/sessions/recurrences` and `POST /api/admin/enrollments`. Continuations of existing bookings (series weeks, makeups/replacements of an existing group session) are not "new group sessions" and stay allowed. The switch moved from Accounts to Academy settings.
- **Step-up mapping:** "manual student credit adjustments" has no standalone endpoint; lesson ledger adjustments are written only by attendance corrections (an operational staff workflow, not step-up). "Subscription creation" maps to Admin invoice (package) creation and to recurring-subscription creation/cancellation; "payment configuration" to the Paymob plan link and pay-per-session settings. Payment proof confirmation has had no UI since 2026-10-24 (dormant API) and is protected server-side. Financial step-ups write a `FINANCIAL_OPERATION` security event when the step-up is accepted.
- **Tenant isolation:** additive migration `20261209100000_tenant_isolation_triggers` (49 same-academy triggers, one generic function). RLS was not introduced: the app connects with one privileged role, so RLS would require per-request session variables (an architecture change). Existing rows are not re-validated by the migration; `docs/specs/tenant-isolation-audit.sql` (read-only) checks them.
- **Indexes:** additive migration `20261209110000_batch5_query_indexes` (7 indexes for Batch 5 query patterns).
- **Branding (B5-31):** `lib/branding.ts` reads an optional per-academy `branding.brandName`; the default keeps the current look ("ZarabicSchool" WhatsApp header). No settings UI added (not in scope).
- **Localized errors (B5-28):** shared `apiErrors` messages for every API error code; Arabic readers never see server English.
- **Release check:** `db:verify` "settled ATTENDED reports without a teacher credit" now applies to PRIVATE sessions with a present teacher only (Batch 5 group policies and teacher absence legitimately have no credit).
- **Dependencies (D3):** next/eslint-config-next 16.4.6; cross-spawn 7.1.2, ws 8.23.1, fast-uri 3.1.9, qs 6.17.1, typescript-eslint 8.75.0 (lockfile updates within existing ranges). Unresolved, documented: `effect` ≤3.22.0 (high, ReDoS) via the Prisma CLI only (`@prisma/config` pins 3.20.0 in every Prisma 7 release; no patched Prisma 7; npm's fix is a downgrade to 6.12.0 — refused); the Jest 30.5 tooling chain (moderate; npm's fix is a Jest downgrade — refused). Neither reaches the production runtime.

## Group sessions as an academy UI setting (owner, 2026-12-08)

- Restore private and group session support from the pre-removal implementation, including Prisma schema, scheduling, recurring series, rosters, reports, notifications and linked records. Keep the independent B5-01 session history changes and its additive migration.
- Keep `20261208090000_remove_group_sessions` and `20261208110000_private_sessions_only` out of the release. The removal decision and its G1/G2 questions below are historical. Retain the existing `session_students` relationship and historical financial links.
- Give Admin an academy-scoped **Show group scheduling options** toggle in Accounts (`/[locale]/admin/users`). Persist the boolean in the existing `academy_settings` table. The read path uses the signed-in academy and the write is Admin-only. This setting controls the UI, with existing session APIs and workers retaining group support.
- Release design: default the group option to off for ZarabicSchool. With the toggle off, staff creation forms offer private scheduling. Existing group sessions remain visible and operational so staff, teachers and families can manage or attend booked lessons and access reports. Turning it on restores the existing group scheduling and enrollment controls.
- Status (updated 2026-12-08, evening): the patch is applied and committed in `a60c3b1`. Only `20261208100000_session_events` is in the migration folder; the two removal migrations are not. The owner reports `migrate deploy` ran and the migration status is clean. Prisma Client generation, `tsc` and `next build` pass on the current checkout.

## Attendance, makeup and expiry directive (owner, 2026-12-08 evening)

Source: "ZarabicSchool — Batch 5 Continuation" §2–§7, plus four owner answers given the same evening. **Supersedes:** Q1 (teacher paid for the original on student absence; same-teacher makeup unpaid); the pay part of Q2 (the original teacher keeps pay when another teacher delivers the makeup); the plan's B5-04 `CARRIED` reservation design; and the D36c Supervisor 7-day limit, for sessions whose report window expired. Rules: BUSINESS_RULES "Batch 5 rules → Outcomes".

| # | Subject | Decision |
|---|---|---|
| A1 | Student absent, teacher present | No deduction, no teacher pay; makeup within the original window; pay only when a makeup completes and its report is approved; never twice across the original and its attempts. |
| A2 | Makeup by another teacher | Owner answer: only the makeup teacher is paid, normally. |
| A3 | Teacher absent, student present | No deduction, no pay, entitlement preserved. |
| A4 | Both absent | Automatic MISSED (Q3); no deduction, no pay. |
| A5 | Repeated absence | Entitlement kept within the original window; deadline never reset; no penalty. |
| A6 | Group sessions | Per-student attendance and deduction; automatic teacher pay only when all attended; partial attendance → Admin sets compensation manually; Supervisor has no compensation controls. |
| A7 | Group makeup | Owner answer: the makeup is its own session and pays the teacher normally. |
| A8 | Expired report, both attended | Staff confirm attendance (owner answer: Admin or Supervisor, no 7-day limit for expired reports) → deduction; teacher pay pending; teacher requests reopening; Admin or Supervisor approves; approval settles the teacher side once. |
| A9 | Attendance corrections | Admin and Supervisor, also after approval; full history; extra pay posted to the next payroll; overpayment → Admin manual reconciliation, no automatic deduction. |
| A10 | Makeup window expiry | Review queue (R11); nothing automatic. |
| A11 | Expired package | Owner answer: Admin or Supervisor approves the makeup with a reason; booked without a new reservation; settles with the existing outside-period Admin flag. |
| A12 | Legacy anchor | Sessions with no recorded original use their current start (confirms the B5-02 owner question). |

### Owner decisions E1–E3 (2026-12-08, night — "Complete Batch 5")

These supersede the conflicting choices below: the Free Trial exclusion from auto-MISSED, released absence credits, and the broad package approval.

| # | Subject | Decision |
|---|---|---|
| E1 | Free Trial auto-MISSED | Trials are included under the same both-absent conditions. The session, trial session, entitlement and outcome review are updated consistently through the existing trial state machine, and the trial goes to the management review queue. No paid credit or payroll enters the trial workflow. |
| E2 | Protected makeup entitlement | After a student or teacher absence, the lesson stays **reserved** for its makeup. It is never returned to the free balance, never usable by other bookings or series, moves atomically to each makeup attempt, is deducted once when a qualifying lesson completes, survives monthly expiry, and is kept pending review when the window expires. Nothing automatic settles, releases, deducts or cancels it. |
| E3 | Exceptional package approval | Allowed only when the student's relevant package has expired. Admin or Supervisor approves with a reason and audit history, and the reserved entitlement is preserved. An active package with too little balance is not a reason. No free credits and no implicit negative balance. |

Gap fixes approved with E1–E3:
- Auto-MISSED uses a durable activation timestamp (catch-up after downtime) instead of a rolling 24 hours.
- One outstanding makeup per original session and student across the whole chain, with no parallel branches.
- Approved-report reopening (B5-07).

### Implementation choices for E1–E3 and phases B–E (2026-12-09, for review)

- **E2 hold:** an absence leaves its reservation RESERVED (approved report, staff resolution, teacher absence, and a re-hold after a correction restore). `transferHold` moves it to each attempt on the same package; cancelling a makeup hands it back to the session it replaced; a correction to present consumes it. Monthly expiry already excludes reserved units, so the package stays ACTIVE while anything is held.
- **E3 "expired":** the held lesson's package is no longer ACTIVE, or its period ended before the makeup start. Without a held lesson, a makeup needs a normal reservation; no approval path creates credit.
- **Chain integrity:** source session locked FOR UPDATE; one SCHEDULED attempt per chain and student; a new attempt only from the latest one (`MAKEUP_NOT_LATEST_ATTEMPT`). Separate original sessions are independent.
- **E1 trials:** an auto-MISSED trial session moves to REVIEW_REQUIRED (trial session and entitlement) with a `SESSION_AUTO_MISSED` trial event (actor: system); staff use the existing no-show disposition. A report inside the window restores it only while that review is undecided.
- **Auto-MISSED activation:** `academy_settings.auto_missed_active_from` is written on first run (create-only). Catch-up is up to 5 batches of 200 per academy per tick.
- **B5-07:** reopening an approved report sets REOPENED with a 7-day `reopen_deadline`. The teacher corrects the content (the attendance outcome is unchanged; attendance changes use B5-03). Re-approval never settles again (`settledAt`). Staff may close an unused reopening.
- **B5-08:** the digest is planned only for teachers with a session in the report window; auto-MISSED sessions count as owing a report.
- **B5-09:** the episode is tracked per student (`students.low_credit_notified_at`), not per package, because bookable lessons are counted across packages. Manual subscription adjustments do not trigger a re-check until the next booking or purchase.
- **B5-10:** link expiry is our own `invoice_payment_links` row (7 days; a resend revokes older links). The signed-in invoice list still lets the payer pay an open invoice; the expiry applies to the shared link. A late valid payment is settled once and flagged `PAID_AFTER_LINK_EXPIRY`.
- **B5-15:** Supervisor approve/reject/identity-review is limited to Student/Guardian applications; Teacher applications get a recommendation (HIRE / DO_NOT_HIRE + note) and the Admin decides.
- **B5-16:** idle is tracked per browser with a signed cookie. Idle sign-outs are not written to the security log (the proxy does not use the database).
- **B5-17:** the step-up list is limited to the operations the spec names (R29: manual payroll adjustments, reversals, disbursements). *Owner question:* which other operations need password confirmation?
- **B5-18:** new actions are recorded at login, step-up and manual payroll entries; never secrets or amounts.
- **B5-25:** link audit — staff destinations added for APPLICATION_NEW, COMPLAINT_OPEN, TEACHER_FLAG and session-less attendance/settlement flags. Trial notices for families keep the home page (the trial card lives there).

### Implementation choices under this directive (for review, not new rules)

- **Credit "carry" reuses the existing mechanism.** A student absence releases the reservation (no deduction); booking a makeup reserves a credit on the makeup. No `CARRIED` status or `makeup_session_id` column is needed.
- **Makeup chain.** A makeup links to the session it replaces (`replacement_for_session_id`). Its window comes from the chain's root session, so attempts never extend it.
- **Eligible for a makeup:** a MISSED or CANCELLED session, or a session where the student is `STUDENT_ABSENT`, with no outstanding (SCHEDULED) makeup for that student.
- **Teacher attendance** is a nullable `sessions.teacher_attendance` (PRESENT/ABSENT), set by Admin/Supervisor. Marking ABSENT on an ended session without an approved report makes it MISSED (`missed_source = TEACHER_ABSENT`) and releases the reservations.
- **Group pay timing.** A group session's teacher credit is created when the last roster report is approved and every student attended. If some attended and some did not, the Admin receives a `GROUP_PARTIAL_ATTENDANCE` item and uses the existing manual payroll entry.
- **Report reopening** is a request table (`session_report_reopenings`), because an expired first submission has no report row to carry a `REOPENED` status.
- **Automatic MISSED scope:** only sessions that ended within the last 24 hours, so the first run after release never rewrites older unreported sessions (forward only, Q16). Free Trial sessions and sessions with recorded teacher attendance are skipped (Free Trials keep their own outcome flow, B5-11). An auto-MISSED session stays reportable on the teacher's report page and home list; submitting reconciles it.
- **Makeup window applies to every replacement**, including those created by approving an outage/absence request. Past the window only an Admin can continue, with a reason.
- **Package approval** (A11) is offered whenever no bookable credit exists, not only for expired packages; the reason is recorded on the `MAKEUP_LINKED` event.
- **Private pay** keeps the original rule for every non-group session (any session type other than GROUP).
- **Corrections** are `ATTENDANCE_CORRECTED` session events (no new table). Credit is restored with an `ADMIN_ADJUSTMENT` of +1. It is re-deducted with a `SESSION_DEDUCTION`, or with a −1 adjustment when a deduction already exists. Removing a teacher credit, whether or not it was paid out, raises `PAYROLL_RECONCILIATION_REQUIRED` for the Admin. Corrections are refused while a makeup for that student is outstanding.

## B5-02 reschedule window — implementation choices (2026-12-08)

Applies Q5 / R07. Recorded for review; none is a new business rule.

- **Academy time zone source (conflict resolved):** Q5, R07 and BUSINESS_RULES say "academy timezone"; an earlier HANDOFF line said "no academy-wide timezone setting". Q5 is the approved decision, so the zone is an Admin setting on the Sessions page, stored in `academy_settings` (`academy_timezone`, default `Africa/Cairo` — the existing user default). Supervisors cannot see or change it.
- **"One calendar month from the original date":** counted in calendar days in the academy zone. The new start may fall on any time up to the end of the same day-of-month one month later; a missing day clamps to the month's last day (Jan 31 → Feb 28/29). Moving a session earlier than its original is not limited by the window.
- **Anchor:** `sessions.original_scheduled_start` (new nullable column, migration `20261208120000_session_original_start`) is set on the first start change and never moved. For a session with no stored value, the anchor is the earliest B5-01 `RESCHEDULED` event's previous start, else the current start. Sessions moved before any history existed therefore count from their current start; no original is invented. **Owner confirmed (A12).**
- **Scope:** only a change of start is checked; an end-only change is not a reschedule of the date. The rule applies to every session moved through `PATCH /api/sessions/[id]`, including trial sessions.
- **Override:** Admin only, reason mandatory, recorded as the `RESCHEDULED` event's reason with `deadlineOverridden: true`. A Supervisor past the window gets 409 `RESCHEDULE_WINDOW_EXCEEDED`.
- **Not in B5-02:** R11 (window expiry → follow-up queue) is implemented in B5-04 as the expired-makeup review queue (A10).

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

## Teacher UI/UX audit decisions (owner, 2026-12-10)

Source: the browser-based teacher audit of 2026-12-09 (147 findings T-001…T-147; report https://claude.ai/artifact/F6uHVzqesRb89qB6fZRKfR; snapshot `.impeccable/critique/2026-12-09T20-00-34Z__webapp-app-locale-teacher.md`). The owner's answers to the audit:
- **Scope and order:** implement all 147 items, phased. Phase 0 (trust and correctness) first, then the teacher's day loop, navigation structure and polish.
- **Arabic numerals:** Western digits 0–9 everywhere in Arabic (dates, times, money, counts). **Supersedes** the 2026-12-06 rule above ("Arabic dates without a time keep Arabic-Indic digits"; `lib/schedules/display.ts` returns `ar-EG` for dates without time).
- **No pre-filled attendance:** the session report asks "did the student attend?" with no default answer. Display and input only. The lock after first submit and every attendance, credit and payroll rule stay unchanged.
- **Merge pages:** Weekly calendar becomes a Week tab of My Schedule. Attendance record and Indicators become tabs under Reports. Announcements and File a complaint leave primary navigation (under More). No record or route data is removed.
- **Gender-aware wording:** Arabic teacher copy follows the teacher's gender where it is stored, otherwise neutral forms. Do not add a gender field without separate approval.
- **Simplify Home money:** Home shows one "due to you" line linking to My earnings, instead of six figures.

## Remaining technical questions (not product-policy blockers)
- **Session history gaps:** Confirm which schedule changes and notification delivery states are currently recorded. Do not invent historical audit entries; any new audit schema is an additive migration requiring separate review.
- **Performance target:** No numeric latency or throughput SLA is specified. Measure a baseline and avoid claims without evidence.

Existing unrelated open questions remain in `docs/specs/phase-09-open-questions.md`; this file does not restate them.
