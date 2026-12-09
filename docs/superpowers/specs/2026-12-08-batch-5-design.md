# Batch 5 — Reconciled Specification and Traceability (Phase 0)

**Status: APPROVED 2026-12-08 with the amendments in §0. Implementation in progress (see the ledger).**

## 0. Final owner amendments (2026-12-08) — supersede the rows they name

Decisions Q1–Q20: `docs/context/DECISIONS.md` → "Batch 5 owner decisions (approved 2026-12-08)".

| Row | Superseding requirement | Status now |
|---|---|---|
| R01 | Auto-MISSED at the first worker run after scheduled end (no join click by anyone, no submitted report, not terminal/rescheduled/cancelled). Reversible; a report within the original 7 days reconciles atomically with an audited event (Q3). | NEW (unblocked) |
| R02 | Original pay once after approval; lesson carried; same-teacher makeup unpaid; other-teacher makeup paid; carried lesson consumed once on delivery. Invariants hold across the **pair**, not per session ID (Q1, Q2). | CONF → NEW |
| R07 | One calendar month from the original date, academy timezone; Admin override with mandatory reason; Supervisor none; no invented originals for old sessions (Q5). | NEW (unblocked) |
| R17, R20 | Admin/Supervisor reopen for 7 days with reason and new deadline; re-approval never resettles; changed money goes through adjustments (Q6). | NEW (unblocked) |
| R19 | **Superseded.** Server-side autosave removed from Batch 5 (Q14). Replaced by **R19b — Report Lifecycle and Version History** for session and monthly reports (versions of submitted content, corrections, rejection + reason, approval, reopening + reason, resubmission, re-approval; Admin full access, Supervisor operational scope, existing teacher/student/guardian access rules; never creates settlement). | R19 SUPERSEDED · R19b NEW |
| R21 | Missing-report digest at **11:00 PM** teacher time, once per teacher per local date, only when obligations remain; replaces the 30-min-after-last-session digest (Q7). | CONF → NEW |
| R23 | Once per low-credit episode on **available bookable** credits ≤ 2; re-arm above 2 (Q8). | NEW |
| R25 | 7-day links + replacement; a valid late provider payment is recorded, settled once, credited once, flagged; a second payment on a settled invoice grants nothing and is surfaced (Q9). | NEW |
| R26 | Existing expiry policies preserved; pay-per-session never expires (Q10). | DONE (no change) |
| R32, R33 | Supervisor approves/rejects Student+Guardian applications and recommends on Teacher applications; Admin hires and owns money; visibility matrix as approved (Q11). | NEW / DONE |
| R36 | Approved: smallest compatible upgrade that fixes the actual advisory (Q12). | NEW (unblocked) |
| R37–R40 | Idle 30/60 min; step-up password confirmation valid **5 minutes**, scoped to user + session, invalidated on logout/revocation/security change; security events (Q13). | NEW |
| **R70** (revised) | Preserve the existing group schema and records. Admin can show group scheduling options for the academy in Accounts. The flag hides new group scheduling and group enrollment actions in the UI when off. Booked groups retain join, reporting and recovery workflows. | SCOPE REVISED |
| **R71** (new) | **Forward-only financial cutover**: new rules never recalculate settled pay or consumed credits; old unsettled cases are categorized for the owner first (Q16). | NEW |
| **R02** (revised 2026-12-08 evening) | Student absent, teacher present: no deduction, no teacher pay; pay only when a makeup completes and is approved, once across the original and its attempts; another-teacher makeup pays only the makeup teacher (DECISIONS A1, A2). Supersedes the Q1/Q2 pair pay. | REVISED |
| **R03** (revised) | Teacher absent: MISSED, no deduction, no pay, entitlement kept (A3). | REVISED |
| **R05, R06** (revised) | Attendance corrections by Admin and Supervisor, also after approval, with full history; extra pay to the next payroll; overpayment → Admin reconciliation (A9). | REVISED |
| **R11** (revised) | Makeup window expiry → Admin/Supervisor review queue; nothing automatic (A10). Package expired → Admin or Supervisor approval with reason (A11). | REVISED |
| **R16, R17** (revised) | Expired report + both attended: staff confirm attendance (Supervisor without the 7-day limit) → deduction; teacher requests reopening; Admin or Supervisor approves 7 more days (A8). | REVISED |
| **R72** (new) | Group sessions: per-student attendance and deduction; automatic teacher pay only when all attended; partial → Admin manual compensation; group makeup pays normally (A6, A7). | NEW |

**Removed scope (not unfinished work):** report drafts, draft endpoints, cross-device sync, autosave timers and dashboard draft indicators.
Date: 2026-12-08. Source directive: "ZarabicSchool — Batch 5 Master Implementation Directive" (owner, 2026-12-08).
Plan: [2026-12-08-batch-5.md](../plans/2026-12-08-batch-5.md). Owner decisions: `docs/context/DECISIONS.md` → "Batch 5 decision requests (pending)", referenced here as **Q1–Q17**.

## 1. Current state (verified 2026-12-08, read-only)

- Branch `remove_overTime_addsomeFetueres`, HEAD `647d214` (Batches 2–4); Batch 1 in `ffdc890`. Uncommitted, docs only: `BUSINESS_RULES.md` (prepaid model), `DECISIONS.md` and `HANDOFF.md` (OpenWA notes), `docs/specs/openwa-event-bridge-recovery.md`. Preserved untouched.
- Stack: Next.js 16.4.3, next-auth 4 (JWT), Prisma 7.10.1 / PostgreSQL, Jest. 96 API route handlers, 53 migrations (last: `20261206120000_session_reminder_two_hours`).
- Database-polled worker: 60 s interval, claims jobs with a conditional `updateMany` (one claimant), stale PROCESSING recovery after 10 min, dedup by unique `notification_jobs.dedup_key`.

### Integrity guarantees that already exist (do not rebuild)

| Invariant | Mechanism |
|---|---|
| One active reservation per (session, student) | partial unique `session_reservations ... WHERE status='RESERVED'` |
| One lesson deduction per (session, subscription) | partial unique `subscription_ledger_session_subscription_deduction_key` |
| One teacher credit per session | partial unique `payroll_ledger_one_session_credit_key` |
| Payroll history immutable | `payroll_ledger_append_only` trigger; `idempotency_key` unique |
| One report per (session, student, type) | unique index |
| One attendance resolution per (session, student) | unique index |
| Approval runs once | approval route claims the SUBMITTED row conditionally; settlement in the same transaction; session row lock ordering (submit `FOR UPDATE`, approve `FOR SHARE`) |
| Payment webhooks replay-safe | `webhook_events (provider, provider_event_id)` unique, `payment_attempts.raw_event_hash` unique |
| Monthly credit expiry once | serializable per-subscription pass, conditional ACTIVE→EXPIRED |
| No hard user deletion | no `user.delete` anywhere; deactivation (`isActive`) + `sessionVersion` revocation |

### Current lifecycle behavior relevant to Batch 5

- **Settlement** (`lib/reports/settlement-seam.ts`, on report approval): ATTENDED → reservation CONSUMED, −1 deduction, one teacher credit (scheduled minutes × effective-dated rate). STUDENT_ABSENT → reservation RELEASED, **no teacher credit** (CONTEXT §143).
- **Session status**: `SCHEDULED | COMPLETED | MISSED | CANCELLED`. MISSED today comes from an approved outage/absence `SessionRequest` (reservation released, replacement session linked by `replacementForSessionId`). COMPLETED/MISSED are immutable in `PATCH /api/sessions/[id]`.
- **Attendance**: per student only (`SessionStudent.attendanceStatus PENDING|ATTENDED|STUDENT_ABSENT`). No teacher attendance field. Evidence = `SessionJoinClick` (button clicks) + the report. No Zoom participant data exists.
- **Manual resolution** (`lib/attendance/resolution.ts`): Admin any time, Supervisor ≤7 days after end; once per roster entry; never payroll; audit row + Admin notice.
- **Rescheduling**: only Admin/Supervisor (`PATCH /api/sessions/[id]`); refused once any report exists; pending notices shift, sent notices re-sent with versioned keys; reservations kept. **No window, no original date, no reschedule event record** (only `SessionLinkAudit` for Zoom links).
- **Reports**: 7-day first-submission window from `scheduledEnd` (`lib/reports/deadlines.ts`); corrections to rejected reports open; monthly reports days 1–7 of the next month. No drafts. No reopening of approved reports.
- **Reminders**: T−120, T+0, T+3 teacher late-start, T+10 Admin, per-session report chain (end, +15, +30), daily `TEACHER_REPORT_DIGEST` 30 min after the teacher's last session.
- **Credits**: `Subscription` (PAY_PER_SESSION never expires; MONTHLY/ANNUAL plans expire unused sessions at period end — CONTEXT §7 CONFIRMED). Low credit = dashboard display only (`LOW_CREDIT_SESSIONS = 2`); **no notification**.
- **Payments**: WhatsApp link → signed-in invoices page; Paymob key created on click, 1 h. No link expiry or regeneration.
- **Auth**: Remember Me 30 days for Teacher/Student/Guardian, 8 h absolute otherwise; `sessionVersion` revocation; "sign out of all devices"; password change requires the current password. **No idle timeout, no step-up re-authentication.** `UserSecurityEvent` covers account actions only.
- **Applications**: `/admin/applications` is ADMIN-only (`proxy.ts`). Statuses `NEW|REVIEWED|APPROVED|REJECTED`; types `GUARDIAN|STUDENT|TEACHER`. Teacher has `approvalStatus`.
- **Notifications**: `NotificationJob` (+ `readAt`), `NotificationRead`; `deliveryStatus` is set by the OpenWA delivery webhook (`/api/whatsapp/status`), so "Delivered" has real evidence when that webhook reports it.
- **Branding**: `lib/site-config.ts` is a static ZarabicSchool config; `Academy` has only `name`; `AcademySetting` is a key/value store.

## 2. Tool and skill inventory (verified)

| Capability | Status | Use in Batch 5 |
|---|---|---|
| Superpowers (writing-plans, TDD, systematic-debugging, verification, requesting-code-review, executing/subagent plans) | installed | methodology, per-slice plans, reviews |
| Impeccable (`.claude/skills/impeccable`) | installed (repo) | Phase 4 UI work |
| Context7 (`ctx7` CLI, `find-docs` skill) | installed | Next.js, next-auth, Prisma, PostgreSQL docs per phase |
| Graphify | binary at `~/.local/bin/graphify`; **no graph built for this repo** | optional relationship discovery; building a graph needs owner OK (writes files) |
| Gitleaks | **not installed** | secret scan: use existing `security-review` / code review instead, or owner approves an install |
| `security-review`, `code-review`, `simplify` skills | installed | Phase 5 reviews |
| Vercel/Next.js agent rules | `webapp/AGENTS.md` + `node_modules/next/dist/docs` | read before Next-specific code |
| `playwright-cli` skill | installed | **not used** (owner: no browser automation) |
| Next.js versions | installed 16.4.3; npm latest 16.5.1; 16.4.x latest patch 16.4.6 | advisory review in B5-19 |

## 3. Requirements traceability matrix

Status keys: **DONE** already implemented · **PART** partially · **NEW** not implemented · **CONF** conflicting implementation · **BLK** blocked on a decision · **DEF** deferred.

| ID | Rule (short) | Current implementation / files | Status | Required change | Deps | Risk | Acceptance | Decision |
|---|---|---|---|---|---|---|---|---|
| R01 | Auto MISSED when nobody recorded entry | staff-visible "ended without anyone joining" only (`lib/dashboard/operations-queues.ts`) | BLK | worker transition, idempotent, skips terminal/rescheduled/reported | R48, R05 | false MISSED when people joined Zoom directly | rerun = no-op; never overwrites COMPLETED/CANCELLED/report-bearing; event recorded | Q3 |
| R02 | Teacher present, student absent: teacher paid, reservation carried to makeup, consumed once | settlement releases reservation, pays nobody | CONF | `CARRIED` reservation linked to makeup; teacher credit on approval; makeup consumes carried reservation; no second teacher credit for the pair | R48, R03 | double pay / double deduction | one credit, one deduction per original+makeup; DB constraints prove it | Q1, Q2, Q16 |
| R03 | Teacher absent, student attended: no pay, entitlement preserved once | approved outage request → MISSED + release | PART | teacher attendance recorded; release once; recovery via replacement | R06 | double restore | release idempotent; no credit row | — |
| R04 | Both absent: no pay, settlement pending review, follow-up queue | partly (follow-up card) | PART | MISSED(source AUTO) keeps reservation RESERVED; queue + Admin decision | R01 | credit consumed/refunded early | reservation untouched until decision | Q3 |
| R05 | Evidence = join events + report + staff validation; clicks not proof | `SessionJoinClick`, reports | PART | label clicks as "join link opened"; no Zoom claim | — | UI over-claims | copy and history say "opened link" | — |
| R06 | Admin/Supervisor attendance correction with actor/time/prev/new/reason; no Supervisor money power | `AttendanceResolution` (student only, once) | PART | teacher + student corrections, history events, financial effects only through settlement/Admin adjustment | R48 | Supervisor indirectly moving money | Supervisor correction never writes ledger rows directly | Q1 |
| R07 | Reschedule within one month of original date; repeats don't extend | none | BLK | `original_scheduled_start`; window check | R48 | wrong month arithmetic/DST | boundary tests per decided rule | Q5 |
| R08 | 7-day rule is reports only; no max reschedule count | true today | DONE | keep | — | — | — | — |
| R09 | After start, only Admin/Supervisor | only staff can reschedule at all | DONE | keep; record event | R48 | — | — | — |
| R10 | Reservation kept; no extra deduction on reschedule | kept (`PATCH` keeps reservations) | DONE | test pins it | — | — | — | — |
| R11 | Window expiry → follow-up queue, no deduction | none | NEW | queue item from `original_scheduled_start` | R07 | — | appears exactly when window passes | Q5 |
| R12 | Obsolete reminders cancelled, new aligned, T−120 kept | done in Batch 4 | DONE | keep | — | — | — | — |
| R13 | Late-start/escalation kept; original vs latest date; every reschedule recorded | late rules done; no record | PART | `session_events` RESCHEDULED with before/after | R48 | — | event per change | — |
| R14 | Report within 7 days of actual session date | from `scheduledEnd` (follows reschedules) | DONE | keep | — | — | — | — |
| R15 | On-time report reviewable after window; no teacher penalty for slow review | review not window-limited | DONE | test pins it | — | — | — | — |
| R16 | No report in 7 days: close, follow-up, pay pending, keep records | close done; list leaves teacher view | PART | Admin/Supervisor "report window closed" queue | — | silently unpaid | session appears in queue | — |
| R17 | Staff reopen expired report window, audited | none | BLK | reopen action + event + deadline | R48 | — | actor/time/reason recorded | Q6 |
| R18 | Monthly reports days 1–7 | done Batch 4 | DONE | keep | — | — | — | — |
| R19 | Server-side draft autosave | none (rule already in BUSINESS_RULES) | NEW | `report_drafts` with version, debounced client, states | — | stale overwrite | 409 on stale version; draft never settles | Q14 |
| R20 | Approved report immutable to teacher; staff reopen; no duplicate settlement | immutable; no reopen | BLK | `REOPENED` status; re-approval skips settlement already done | R17 | duplicate pay | unique indexes + test | Q6 |
| R21 | Daily 12:00 PM missing-report reminder | digest 30 min after last session | CONF | move/add noon reminder in teacher zone, dedup per teacher/date | — | double reminders | one per teacher per local date | Q7 |
| R22 | Credit lifecycle: reserve ≠ consume; no duplicate deduction/restoration; no overspend | constraints above; reserve in `lib/credits/reserve-credit.ts` | PART | add CARRIED path; DI review of reserve concurrency | R02, R42 | overspend under concurrency | concurrent-reserve integration test | Q17 |
| R23 | Low-credit notice at 2, no repeats | display only | NEW | worker/settlement trigger, payer resolution, re-arm | — | spam | one notice per crossing | Q8 |
| R24 | Plan credits = prepaid entitlements, source kept, no double count | `Subscription.packageType`; annual grants partly blocked (Phase 6b) | PART | verify read model counts once; no entity merge | — | double count | balance query test | Q10 |
| R25 | 7-day payment link, replacement link, late payments safe | none | NEW | `invoice_payment_links` (hashed token, expiry), regenerate (Admin), webhook unaffected | Paymob docs | dropping a real payment | expired link refuses; provider payment still settles once | Q9 |
| R26 | No auto deletion of unused credits unless approved+disclosed | plan expiry (CONFIRMED rule) | PART | keep pay-per-session; confirm plan expiry disclosure | — | — | — | Q10 |
| R27 | Compensation by session date, after approval, historical rates, no duplicates, no rewrite | done (Batch 4 + PAY-01..06) | DONE | extend to R02 makeup pairing | R02 | — | — | Q1 |
| R28 | Teacher earnings inquiries (teacher + Admin only) | none | NEW | `earnings_inquiries` + history | — | Supervisor leak | Supervisor gets 403/absent | Q15 |
| R29 | Manual adjustments Admin-only, reason, audit, no destructive edits | payroll + subscription ADMIN_ADJUSTMENT with reason | PART | add step-up auth + security event | R39, R40 | — | — | Q13 |
| R30 | Free Trial: no paid credit, existing teacher rules, compatible | done | PART | regression tests with new attendance/MISSED rules | R01–R04 | trial auto-MISSED semantics | trial never deducts | — |
| R31 | Admin = academy owner, no cross-academy | `academyId` scoping in DAL | DONE | covered by R45 audit | R45 | — | — | — |
| R32 | Supervisor reviews/accepts/rejects Student+Guardian applications; reviews teacher applications; Admin hires | Admin-only | NEW | proxy + API role sets; teacher-application recommend action | — | Supervisor provisioning accounts | Supervisor sees no money in the flow | Q11 |
| R33 | Financial access unchanged; interpretation proposed | current rules match the proposal | DONE | none unless owner expands | — | — | — | Q11 |
| R34 | Same person, multiple role identities, no privilege merge | one role per `User`; same-role identity matching | DONE | keep; test cross-role access | R45 | — | — | — |
| R35 | Data-modification rules kept, sensitive changes logged/notified, server-side authz | `UserSecurityEvent`, security notices | PART | extend events (R40) | R40 | — | — | — |
| R36 | Next.js security upgrade | 16.4.3 flagged by Next's own advisory check | BLK | read advisory, upgrade to patched version | — | breaking change | build + focused tests pass | Q12 |
| R37 | Idle timeout Admin 30 min, Supervisor 60 min, server-side, polling excluded | none | NEW | signed activity marker checked in proxy/DAL | — | polling keeps alive | passive routes don't refresh | Q13 |
| R38 | Remember Me 30 days T/S/G; privileged idle rules win; revocation kept | done | DONE | keep; tests stay green | R37 | — | — | — |
| R39 | Step-up re-auth for sensitive operations | password change only | NEW | recent-password confirmation for listed ops | — | friction | op refused without fresh confirmation | Q13 |
| R40 | Security event logging | account events only | PART | add auth, privilege, financial-op events | — | logging secrets | no secret fields in schema | Q13 |
| R41 | Never log secrets/PII | existing logger conventions | PART | review new logs in Phase 5 | — | — | — | — |
| R42 | DI-01..04 per existing plan, reconciled | plan exists, process-shaped, not started | NEW | reconcile (section 5) | Q17 | — | — | Q17 |
| R43 | Integrity hotspots (reservations…MISSED) | many constraints exist | PART | gaps in section 5 | R42 | — | — | — |
| R44 | Deactivate, don't delete | done | DONE | keep | — | — | — | — |
| R45 | Tenant isolation everywhere | DAL `academyId` scoping; not audited end-to-end | PART | audit 96 routes, worker, storage | — | cross-tenant read | audit table + targeted tests | — |
| R46 | No destructive historical changes | rule followed | DONE | keep | — | — | — | — |
| R47 | Migration discipline | followed | DONE | additive migrations only, ordering doc | — | — | — | — |
| R48 | Session history events | sources scattered; no event table | NEW | `session_events` append-only + composed view | — | partial history pre-release | each listed event recorded from release | Q4 |
| R49 | Event fields (academy, actor/origin, before/after, reason, refs) | — | NEW | in table design | R48 | — | — | — |
| R50 | Admin full, Supervisor without money | — | NEW | server-side field filtering | R48 | leak via JSON | Supervisor response has no money keys (tested) | — |
| R51 | Queued/Sent/Failed/Delivered, Delivered only with evidence | `status` + `deliveryStatus` (webhook) | PART | map states; "Delivered" only from webhook | — | over-claim | — | — |
| R52 | Corrections as new events, no history rewrite | — | NEW | append-only trigger | R48 | — | delete/update rejected by DB | Q4 |
| R53 | Teacher dashboard items | most done (Batches 3–4) | PART | add drafts, inquiries, request status, payment history | R19, R28, R54 | — | — | — |
| R54 | Teacher requests from a session, status/history | `SessionChangeRequest`, `SessionRequest` exist | PART | entry points on session pages + status list | — | new categories | reuse existing kinds only | — |
| R55 | Admin dashboard items | mostly done | PART | attendance/reschedule/report-window/DI exceptions | R01–R17 | — | — | — |
| R56 | Supervisor dashboard items | mostly done | PART | add exceptions, applications, history links | R32, R48 | money leak | — | Q11 |
| R57 | Student/Guardian dashboard items | mostly done | PART | reserved/carried lessons, makeup status | R02 | finance wall | `studentFinanceBlocked` respected | — |
| R58 | In-app notifications link, read/unread, no dupes, no money in text | `inbox.ts`, `job-href.ts`, reads | PART | audit kinds/links for new events | — | — | — | — |
| R59 | Free Trial integration review, gate stays open | — | PART | review only | R30 | over-claiming | register untouched | — |
| R60 | Design system, `/account` modernization | legacy classes on `/account` etc. | NEW | Impeccable pass | — | — | — | — |
| R61 | Localize errors, no raw English server text | partial | PART | error-code → message maps | — | — | — | — |
| R62 | Responsive review (no browser claims) | — | PART | code review only | — | — | — | — |
| R63 | Loading/empty/error/success/disabled/saving states | partial | PART | per changed surface | — | — | — | — |
| R64 | 12-hour time everywhere | done Batch 4 (native inputs excepted) | DONE | apply to new surfaces | — | — | — | — |
| R65 | DB performance | digest per-teacher query (known), unbounded lists to check | NEW | query review + indexes from real patterns | — | changing totals | totals unchanged (tests) | — |
| R66 | Worker performance/safety | sound claim model | PART | review; no new infra | — | — | — | — |
| R67 | Six lint warnings | present | NEW | fix | — | — | 0 warnings in those files | — |
| R68 | SEO/GA4/Ads | planned separately | DEF | none in Batch 5 | — | — | — | — |
| R69 | Brand kit compatibility | static `site-config.ts` | PART | academy-aware accessor only where cheap | — | scope creep | current look unchanged | — |

**Totals:** DONE 17 · PART 30 · NEW 14 · CONF 2 (R02, R21) · BLK 5 primary (R01, R07, R17, R20, R36) + decision-gated parts of others · DEF 1.

## 4. Conflicts with recorded rules (to record in DECISIONS.md on approval)

1. **R02 vs CONTEXT §143 / settlement-seam**: a student absence currently gives the teacher nothing; Batch 5 pays the teacher. The directive supersedes CONTEXT §143 for reports approved after release (Q16: no recalculation of history).
2. **R01 vs 2026-12-06 ruling "missed sessions are not automated"** and TD-TR-05: now approved; join clicks remain non-proof (R05), so the trigger must use "no click by anyone and no report" plus a grace (Q3).
3. **R21 vs Batch 4 digest timing** (30 min after the last session): the owner now specifies 12:00 PM (Q7).
4. **R26 vs plan expiry**: CONTEXT §7 "no rollover" is a confirmed rule and stays unless the owner changes it (Q10).
5. **DI plan vs directive**: the DI plan says "deferred until Free Trial verified" and "run approved regression suites"; the directive authorizes DI now and forbids full suites. DI-04 becomes targeted tests only.
6. **CONTEXT §4 "Admin provisions all accounts" vs R32**: Supervisor approval of Student/Guardian applications provisions accounts (Q11).

## 5. DI-01..04 reconciliation

The existing plan defines a process, not invariants: DI-01 inventory → DI-02 prioritize → DI-03 one invariant at a time with a failing test → DI-04 verification. Kept as-is, with the directive's hotspots as DI-01's starting inventory:

| Hotspot | Existing guard | Gap to confirm in DI-01 |
|---|---|---|
| Reservations | partial unique (RESERVED) | concurrent reservation against one subscription's last credit (check-then-write in `reserve-credit.ts`?) |
| Consumption | partial unique deduction | CARRIED reservation consumed by makeup exactly once (new) |
| Restoration | release is a status update | double release / release after consume (needs conditional update test) |
| Makeup | `replacementForSessionId` | one makeup per carried reservation (new unique) |
| Payroll accrual | one credit per session | original+makeup pair pays once (new rule, Q1) |
| Payroll payments | append-only + idempotency key | — |
| Payment webhooks | event/hash uniques | late payment after link expiry (Q9) |
| Report approval | conditional claim | reopen → re-approve must not resettle (new) |
| Reminder jobs | dedup key | noon reminder key (new) |
| Auto MISSED | — | conditional `SCHEDULED→MISSED` update (new) |

Real concurrency invariants cannot be proven with mocks: DI-03/04 need the isolated PostgreSQL (Q17).

## 6. Proposed schema changes (all additive; drafted in Phase 1/2, never applied to shared DBs)

| Change | For |
|---|---|
| `sessions.original_scheduled_start timestamptz NULL` (set on first reschedule; NULL = never moved) | R07, R11, R13 |
| `sessions.teacher_attendance` enum `PENDING|PRESENT|ABSENT` default PENDING | R02–R06 |
| `sessions.missed_source varchar(16) NULL` (`AUTO|REQUEST|STAFF`) | R01, R04 |
| `SessionReservationStatus` + `CARRIED`; `session_reservations.makeup_session_id uuid NULL` FK, unique where not null | R02, R22 |
| `session_events` append-only (academy, session, event_type, actor_user_id, actor_role, origin, before, after, reason, refs, created_at) + trigger rejecting UPDATE/DELETE | R48–R52 |
| `ReportStatus` + `REOPENED`; `reports.reopened_at/by/reason/reopen_deadline` | R17, R20 |
| ~~`report_drafts`~~ — **removed** (autosave out of scope, Q14) | ~~R19~~ |
| `report_versions` (academy, report_kind SESSION/MONTHLY, report_id, version int, content json, submitted_by, submitted_at; unique (report_kind, report_id, version)) + `report_events` (academy, report_kind, report_id, session_id NULL, student_id, month_key NULL, event_type, actor, actor_role, from_status, to_status, version, reason, created_at), both append-only | R19b |
| Retain `SessionType`, session and series type columns, and the existing session-student relationship. Store the UI flag in `academy_settings`. | R70 |
| Pair-level settlement guard: carried reservation links original → makeup with a unique `makeup_session_id`; makeup consumption keyed to the carried reservation so a pair can be consumed once; teacher-pay rule for the pair enforced in settlement with a unique key on (original session, makeup) for any makeup credit. Final shape set in the B5-04 slice plan after review. | R02, R22 |
| `earnings_inquiries` + `earnings_inquiry_events` | R28 |
| `invoice_payment_links` (invoice, token_hash unique, expires_at, created_by, revoked_at) | R25 |
| `subscriptions.low_credit_notified_at timestamptz NULL` | R23 |
| `UserSecurityAction` new values (login, idle timeout, step-up, privilege, financial op) | R40 |
| Indexes only from measured query patterns | R65 |

Enum additions on PostgreSQL cannot be used in the same transaction they are added in; each enum change gets its own migration ahead of the code using it.

## 7. Security and data-integrity risks

1. **Double payment / double deduction** across original+makeup — mitigated by DB uniques, not code checks.
2. **Auto-MISSED false positives** (Zoom opened directly) — grace window + reversible staff correction + history.
3. **Supervisor financial leakage** through session history, inquiries, applications or notification payloads — server-side field filtering with tests asserting absent keys.
4. **Idle timeout bypass** by background polling — explicit passive-route list; activity only on navigation and mutations.
5. **Payment-link tokens** — store hashes only; a link expiry must not block a real provider payment (Q9).
6. **Enum migrations** ordering and partial deploys — release ordering doc (migration before code).
7. **Next.js upgrade** regressions — patch line first; full `next build` + focused tests.
8. **Unverified concurrency** if no isolated DB is approved — would leave DI-03 "implemented, not verified".
9. **History gaps**: events before release cannot be reconstructed without a backfill (not authorized).

## 8. Deferred work register

| Item | Why deferred |
|---|---|
| SEO, GA4, GTM, Google Ads (R68) | separate phase by directive |
| E2E, Playwright, browser and visual 390/1440 checks | owner instruction |
| Free Trial delivery register gates (all 7 open) | browser/DB acceptance deferred |
| Real WhatsApp sends, OpenWA | out of scope |
| Zoom attendance verification | no reliable data source exists |
| Historical backfills (session history, original dates, low-credit flags) | needs explicit approval |
| Branding editor / multi-tenant SaaS settings | not approved |
| OTP layer | TD-02 |
| Graphify graph build, Gitleaks install | owner approval (writes files / new tool) |

## Final status (2026-12-09)

Closed under the owner's "FINAL DIRECTIVE — Complete and Close Batch 5": B5-01 … B5-35 implemented; decisions D1–D7 in `docs/context/DECISIONS.md`; per-task status and evidence in `.superpowers/sdd/2026-12-08-batch-5/progress.md`. The historical group-removal items (B5-P2 … B5-P4, removal migrations) are superseded: group sessions are a per-academy feature (D5). Migration list for release: seven Batch 5 feature migrations + `20261209100000_tenant_isolation_triggers` + `20261209110000_batch5_query_indexes`.
