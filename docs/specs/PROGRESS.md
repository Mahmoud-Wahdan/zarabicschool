# Zarabicschool — Project Progress

> **Protocol:** Always read this file first in any new session. After completing any meaningful chunk of work, update the status table and the current phase's spec file. Never regenerate this file from scratch — extend it.
>
> Last updated: 2026-12-02

## 2026-12-01 Free Trial continuation — active

- The owner authorized completion of the existing Free Trial implementation in the original repository and explicitly includes existing eligible Students, regardless of registration date. Preserve public-Application identity review; do not infer identity from phone/email.
- Active branch/HEAD at continuation start: `remove_overTime_addsomeFetueres` / `9b7a455`. No production database access, migration, deployment or remote push is authorized.
- Reuse existing TrialEntitlement/TrialBookingRequest/TrialSession/TrialEvent/TrialConversion schema, request/scheduling APIs, report settlement/payroll seam and payment conversion. Do not rebuild working functionality or edit the applied Free Trial migration.
- Inventory: entitlement creation and lifecycle backend exist, but eligibility is not checked comprehensively and legacy Students are not materialized; Admin `/[locale]/admin/trials` is read-only and lacks grant and operational controls; basic Student/Guardian/Teacher surfaces exist but full dashboard parity and navigation/action coverage remain to verify.
- Exact gaps: paid/trial-history eligibility (zero credits alone is not eligibility); accessible existing-Student request; Student-management Grant Free Trial action; full Admin and finance-free Supervisor operations; complete Student/Guardian/Teacher status, scheduling, reporting and follow-up journeys.
- Documentation and plan amendments are in progress. No application source/test files have been modified yet. Fresh baseline `npm test -- --runInBand` passed 35 suites / 173 tests with explicit localhost-only `DATABASE_URL` and `TEST_ALLOWED_DB_HOST=127.0.0.1`; port 65432 was confirmed closed. Jest emitted dotenv `injected env (0)` diagnostics through existing setup. `npx prisma validate` and `npm run db:generate` also passed against the existing schema with the dummy localhost URL; neither connected to a database. These checks predate behavior changes and must be repeated after implementation.
- Current verification status: unit/static/database/browser checks must be run fresh. Fresh probe: no `psql`, `postgres`, `pg_ctl`, Docker or Bash; `wsl --status` exits 50 and no usable distro is installed. Playwright config loads `.env`, references missing setup/teardown, can start real OpenWA and requires `sh`; do not run it unchanged or use the Supabase URL/production data.
- Loaded/used skills: Using Superpowers, Brainstorming, Writing Plans, Executing Plans, Test-Driven Development, Subagent-Driven Development, Systematic Debugging, Requesting Code Review, Receiving Code Review, Verification Before Completion and Impeccable. Additional specialist skill attempts (Frontend Design/UI/UX, Next.js, React Best Practices, Prisma, PostgreSQL, Accessibility, Playwright, Application Security) were unavailable; read the current Next.js and Impeccable project guidance.
- Continue from `docs/superpowers/plans/2026-11-30-free-trial-implementation.md` Tasks 7–11 and `.superpowers/sdd/2026-11-30-free-trial-implementation/progress.md`. Complete Free Trial before broader Data Integrity/dashboard work.

## Historical 2026-12-01 SUP-01 verification and Free Trial planning (superseded below)

- SUP-01 was implemented in the original repository after transfer from `feature/free-trial-workflow`: academy-scoped pending `SessionChangeRequest` count, distinct localized Supervisor action, and regression tests.
- Status: **IMPLEMENTED — AVAILABLE CHECKS PASSED — E2E VERIFICATION PENDING.**
- Verified from the original checkout: focused Jest 1/1 with dummy `DATABASE_URL` and `TEST_ALLOWED_DB_HOST=127.0.0.1` (mocked DB call; no database service listening), changed-file ESLint, `git diff --check`, `npm run db:generate`, `npm run dev:clean`, and `npm run typecheck`.
- E2E remains pending: `playwright.config.ts` references missing `e2e/support/global-setup.ts` and `global-teardown.ts`; the historical fixture is unsafe to reuse unchanged (ambient DB URL, writes to the seed academy, missing helper). No isolated local PostgreSQL fixture/service is available. `.env` points to remote Supabase and was not used for tests.
- Corrected the transferred Supervisor E2E's corrupted Arabic accessible-name string to the current locale value; browser verification remains blocked by the infrastructure above.
- Static locale assertion, targeted ESLint, `npm run typecheck`, `git diff --check`, and edited-file whitespace scan pass for that correction. This does not substitute for Playwright.
- The prior status claimed Free Trial Task 1 was blocked before implementation and that no trial code existed. This was the pre-continuation snapshot; the current branch contains substantial Free Trial schema/backend/UI code, and that blocker is superseded for persisted Student identities. Public Application identity safeguards remain in effect.
- The existing registered-user rule is unchanged. Do not infer identity from household-shared contact data or automatically reuse/merge/delete accounts. Broader Data Integrity implementation remains deferred until trial verification and separate authorization.
- Exact evidence and current workspace details are in `docs/context/CURRENT_STATE.md` and `.superpowers/sdd/2026-11-30-supervisor-reschedule-queue/`.

## 2026-11-30 Takeover planning

Initial takeover planning and historical repository evidence are tracked in [`docs/context/CURRENT_STATE.md`](../context/CURRENT_STATE.md). The master plan is [`docs/superpowers/plans/2026-11-30-zarabicschool-project-takeover.md`](../superpowers/plans/2026-11-30-zarabicschool-project-takeover.md). The initial audit preceded SUP-01 transfer and the current verification; historical phase verification below predates current branch changes.

## Phase Status

| # | Phase | Status | Last Updated | Note |
|---|-------|--------|--------------|------|
| 1 | Foundation | Complete | 2026-10-06 | Auth/RBAC, username login, forced-password and Supervisor boundaries verified; development DB seeded; 40 tests, clean handle exit, static checks, and build pass |
| 2 | Educational Management | Complete | 2026-10-06 | CRUD, relationships, enrollment UI, migration, and development seed verified; Supervisor application access removed; database-backed tests deferred |
| 3 | Schedules & Sessions | Complete | 2026-10-11 | Closed by the owner after the manual test. Batches 1-4 verified: scheduling-assignments schema/migration (owner-applied), detailed error codes with offending ids, shared Zoom format validation, smart session forms, assignments hub, approval-time teachers, worker, demo seed (4× idempotent), clear-demo verified, E2E spec staged; final checks green (validate/typecheck/lint 10 suites / 111 tests/build) |
| 4 | Live Learning (Zoom links) | Complete | 2026-10-14 | Closed by the owner on 2026-10-14. Implementation + tests complete (12 suites / 149 tests green; gap review in review-before-phase-04.md). Reminder: migration `20261012000000_phase4_link_audit` must be applied if not yet (it activates link-change audit writes + their test assertions) |
| 5 | Session Reports & Attendance | Built and tested — open items only | 2026-10-30 | Reports (per student, submit-time visibility, strict freeze, approval-gated settlement), attachments (Cloudinary), outage requests, monthly reports, report languages, manual attendance resolution (S-01). Tests: reports, visibility, report-attachments, session-requests, late-report-chain, monthly-reports, attendance suites; E2E report lifecycle (2026-10-29). Open: owner browser review; reservation-without-report list for the Admin (D84, worker fix B4) |
| 6 | Financial Management | Built and tested — open items listed | 2026-10-30 | Paymob checkout + signed webhook (order-id match, audit, anomaly flags), settlement seam, payroll ledger (credits, categorized adjustments, reversal, disbursements), invoices, plans, exchange rates, credit expiry, automatic renewal (behind FEATURE_AUTO_RENEWAL), payment link (rolling 24 h, D81), Admin partial refunds + payer refund requests. Tests: payments-webhook, money-guards, payroll-money, refunds, refund-requests, renewal, credit-expiry suites + E2E finance/billing. Open: refund PENDING completion + held sessions (B1, design shown), payroll statements/payments/advances (Part D, D86/D87), USD through Paymob (D74, not built), annual plans (disabled), real Paymob test-mode run (Layer 2, owner) |
| 7 | Admin & Reports | Built and tested | 2026-10-30 | Announcements (WhatsApp throttle + in-app), complaints (staff-only), click timeline, evaluation summaries, post-session prompt, late-start rules. Tests AN/CP/CT/EV/LS suites + E2E family/complaints. Open: self-service announcement opt-out (owner) |
| 8 | Testing & Launch | Test suites done; launch steps open | 2026-10-30 | 2026-10-29: Jest 92 suites / 771 tests green; Playwright whole-site E2E 104 tests (crawl every page × role, access control, OWASP Top 10, Session 1/2 plans); WhatsApp live test done by the owner (D79). Open: monitoring/alerting, production hosting + deploy, backup/restore drill, mobile-viewport and RTL visual review, Paymob Layer 2 (owner), `fast-uri` moderate advisory |
| 9 | Refinements & UI/UX Polish | In progress — most slices done | 2026-10-30 | Done: S-00…S-15 (return page, attendance resolution, teacher approval, time zones, join window, WhatsApp icon, inbox, roster changes, daily schedule, Supervisor finance view, calendar, performance + Admin home, deductions/bonuses, payment link + refunds, Stitch UI, payer refund request), G1 bug fixes, L latency, automatic renewal. Open: review fixes B1–B4 (designs waiting for the owner, 2026-10-29), Admin/Supervisor teacher schedule board (Part C), payroll statements and advances (Part D), OQ-14 assignments list, OQ-R3–R5 (Paymob), D47 week start (PROPOSAL) |

## 2026-10-30 (later) — MVP close-out for staging (branch `mvp/staging-readiness`)

- **Owner decisions:**
  - D94: advances removed from the MVP. Nothing was ever built or migrated; deferred in CONTEXT §18.
  - D95: staging = an ngrok static free domain, a separate demo DB, `next start` and a separate worker. This is
    not the production hosting decision.
- **Built (test-first):**
  - the worker as its own process (`WORKER_MODE=separate` + `npm run worker`; WM-01..03);
  - `npm run db:verify` (read-only, counts only, 24 checks);
  - `.env.example` completeness guard (ENV-01: six missing names added);
  - a fix so the standalone worker exits on SIGTERM.
- **Staging:**
  - runbook `staging-runbook.md`, rehearsed on a separate database through a local HTTPS stand-in for ngrok;
  - login and the forced password change work over HTTPS with the public origin; the cookie is `__Secure-`;
  - no Zoom link in the session list; WhatsApp and Paymob are off.
- **Waiting for the owner:**
  - explicit OK on SQL S-10 (B1 refund hold), S-11 (B4 worker loops) and S-12 (Part D statements and payments,
    without advances);
  - "go" for the Paymob test-mode run;
  - confirm Dodo (CONTEXT §20.3) vs Paymob USD (D74).

### 2026-10-30 (owner corrections)
- **D96 (D80/D89 corrected):** booking now works DURING the renewal grace and is refused only from the stored
  `grace_ends_at` on, while still PAST_DUE. The grace length is the Admin setting `billing.renewal_grace_days`
  (1–14, default 3; ADMIN-only route). No SQL: `grace_ends_at` already existed. Tests GR-01..06, RN-05b, GS-01..04.
- **D90 behind ngrok:** test LT-07 proves the lockout keys on the trusted-proxy entry of `X-Forwarded-For`
  (a forged left entry changes nothing; two testers behind one tunnel are separate). Counter reset on restart
  documented (runbook, Known risks).
- **Waiting for the owner's OK (SQL, nothing applied):** S-10 (B1), S-11 (B4), S-12 (Part D).

### Known risks / Post-MVP (2026-10-30)
- **OpenWA ban risk:** OpenWA is unofficial WhatsApp automation. The number can be banned at any time, so WhatsApp
  is never the only channel: every notice also exists in-app (CONTEXT §8). Use a dedicated number, keep the send
  spacing and throttles, and switch numbers before real data (CONTEXT §7.9).
- **No attendance verification (trust model):** attendance and pay rest on the teacher's report (CONTEXT §6).
  The safeguards are the report rules, approval before money, the join-click log (soft evidence), and family
  visibility. A Zoom API verification layer and a dispute button are Post-MVP.
- **USD gateway still unverified:**
  - CONTEXT §20.3 records Dodo Payments as the USD choice, "verification still required".
  - D74 (2026-10-29) says USD through Paymob with the same keys, pending Paymob's approval.
  - Both are unverified and nothing USD is built (checkout answers NOT_CONFIGURED). **CONTEXT §20.3 and D74
    disagree: the owner should confirm which one stands.**
- **Hosting OPEN:** production hosting is undecided. Staging is a temporary ngrok tunnel on the owner's PC (D95),
  not a production plan.
- **Also open for launch:**
  - in-memory rate limits and login lockout (D90): one app instance only, and **a restart clears every counter
    and block** (accepted for staging only; production needs a shared store such as Redis or a DB table);
  - no monitoring or alerting;
  - no backup/restore drill;
  - secrets rotation (D21);
  - the Paymob test-mode run (Layer 2, after "go");
  - `npm audit`: 1 moderate (`fast-uri`).
- **Deferred:** teacher advances (D94, CONTEXT §18).

## 2026-10-30 — branch fix/review-2026-10-29 (local, not pushed)

- **Done (test-first, one commit each):**
  - `.claude/` untracked;
  - owner decisions D79–D87 recorded, with D73 confirmed and OQ-R2 / OQ-S13-1 closed;
  - payment link limited to one per rolling 24 h (D81);
  - the session list never returns a Zoom link (B5);
  - the rate-limit store drops expired buckets;
  - real IANA time zones required on session create, update and series;
  - CSP and client-IP follow-ups;
  - docs refreshed (schema §31, business-model, encoding, phase 5–9 status).
- **Waiting for the owner (design + SQL, nothing built):**
  - `review-2026-10-29-fixes.md`: B1 refund hold (SQL S-10), B2 reschedule, B3 guardian, B4 worker loops
    (SQL S-11), D80 grace booking, login lockout;
  - `slices/S-16-teacher-schedule-board.md` (Part C);
  - `slices/S-17-payroll-statements-payments.md` (Part D, SQL S-12).
- **Verified 2026-10-30:**
  - `tsc` exit 0, `npm run lint` exit 0, `npm run build` exit 0;
  - Jest: 93 suites / 781 tests, 0 failed (8 shards, each exit 0);
  - Playwright: 104 tests, 100 passed and 4 skipped (the OpenWA specs; this run had OpenWA off), exit 0;
  - 0 test academies and 0 `demo_test_*` users left.

## 2026-10-29 — branches merged, whole-site E2E, OWASP dynamic pass

- **All branches merged** into the working branch and `main` (feature/whatsapp: only its new files — Impeccable skill + `answer_on_phase-09-open-questions.md`, its tip carried unresolved conflict markers; whatsapp-clean, stitch-ui and the phase-1/2/3 branches recorded as merged, their content was already here).
- **Jest: 92 suites / 771 tests green** (768 in the first run + 3 added today) on a local PostgreSQL 16 (all 44 migrations + demo seed), Node 24 (Prisma 7's ESM client needs Node ≥ 24.9 under Jest; 8 shards with a 6 GB heap — one in-band run ran out of memory). One real bug found and fixed: weekly series across the Cairo DST fall-back (991281b).
- **Playwright whole-site E2E** (`webapp/e2e/`, README there): every page × role × ar/en, Session 1 §5.1–5.3 and Session 2 §3 journeys, bookings, family flows, OWASP Top 10 dynamic checks, the real OpenWA gateway. Results: phase-08 log 2026-10-29; findings: security-review.md "Dynamic E2E pass". Fixed: public subjects across academies (20e4e6c).
- **OpenWA** now runs from `zarabicschool/OpenWA` in the cloud session (upstream v0.26.0); WhatsApp itself is blocked by the session's network policy, so no phone was linked. New finding G-WA-1 (a send while the session is down is failed for good).
- **Dev tunnel:** `dev-tunnel.md` switched from ngrok to Cloudflare Tunnel (not measured yet — Cloudflare is blocked in the cloud session).
- **Security fixes (same day):** G-A02-1 — nonce-based CSP on every page (`proxy.ts`), HSTS (production, short `HSTS_MAX_AGE`), Permissions-Policy; G-A07-5 — rate limits use the proxy-added `X-Forwarded-For` entry (`TRUSTED_PROXY_HOPS`, default 1). Owner: set `TRUSTED_PROXY_HOPS` and raise `HSTS_MAX_AGE` on the real host (deploy-checklist §1/§8).

## Where to resume (2026-10-27, master execution prompt)

- **Phase 9 sources of truth:** `phase-09-decisions.md` (D1–D49), `phase-09-plan.md` (slices S-00..S-14 + traceability table), `phase-09-open-questions.md` (OQ-1..OQ-17 + SQL S-1..S-6 waiting for the owner). `phase-09-refinements.md` is history only. Slice files: `docs/specs/slices/`.
- **Part 1 (docs): done** (9c0e681). **Part 2 S-00: done** except M-2 (answered → D32, to build). Local commits, none pushed: f5ee13c (#1/#4/#5/#6), 5e736ee (return page), 7c9ed20 (I-1), 4bf4631 (M-1), 2f80028 (M-3/M-4), bf017fa (I-3), ecc3336 (I-2), f5cf69b (#8), 9087657 (#3). Log: `slices/S-00-in-flight.md`.
- **S-04 done (2026-10-27, f7b544a):** Admin join-window setting (5–120, default 30) + reminder at the window opening with the platform link (replaces T−2h) + re-timing of pending reminders on save (D28). Log: `slices/S-04-join-window.md`.
- **Verified read-only 2026-10-27:** test invoice 77a79542… = PAID, ACTIVE subscription, exactly one INITIAL_PURCHASE (+8); one SUCCEEDED + one FAILED attempt; audit CREATED/FAILED/PAID. Return page `/ar|en/payments/paymob/return` answers 200 on a fresh `next dev`.
- **Owner answers 2026-10-27:** OQ-4 (D28), OQ-5 (D31), OQ-6 (D29), OQ-7 (D30), OQ-16/M-2 (D32), M-5 keep the 32-bit cap (D33), OQ-15 dropped (D34).
- **M-2 done (469fe82, D32); S-00 complete.**
- **S-05 done (D17):** phone + wa.me icon in the staff people lists.
- **Full-suite checkpoint 2026-10-27:** 53 suites / 516 tests all green (1193 s, dev stopped); seed identical before/after, nothing left behind (phase-08 log).
- **OQ-1 answered → D36**; OQ-17 (close a session without a report) OPEN; OQ-9 trial clean-up done (D35).
- **Owner answers 2026-10-27 (answer_on_phase-09-open-questions.md):** S-1 SQL APPROVED with an extra CHECK (D37) — migration file `20261027120000_attendance_resolutions` created, **NOT applied: the owner applies it**; cleanup helper + ATT-CC-01/02 lock tests added. OQ-2 (D38), OQ-3 (D39), OQ-8 (D40), OQ-11 (D41), OQ-12 (D42), OQ-13 (D43) answered. "MOTO" renamed everywhere in the docs to card-not-present auto-renewal via Paymob subscriptions (D44).
- **Done 2026-10-27 (owner order):** (1) Africa/Cairo time-input fix 1a36fe0, (2) M-2 reversed ce236b4 (D45), (3) i18n key tests + key fix 2dd1da1, (4) S-09 done f7e5ffe (D29). Then: time-zone audit 360e7cc (D48, `slices/TZ-audit.md`), S-01 built eab5938 (5 tests wait for S-1b), S-10 624bbae. S-1c applied (S-01 12/12), S-11 136e63f + 8d8d1eb, S-08 df54860. **Next:** SQL S-2..S-6 one at a time (S-5/S-6 need an explicit OK), then S-02, S-03, S-06, S-07, S-12, S-13; S-14 parallel. A full-suite checkpoint needs `next dev` stopped. Then S-10, S-11, S-08; SQL S-2..S-6 one at a time (S-5/S-6 need an explicit OK); S-01 code after the owner applies the S-1 migration.
- **Automatic renewal (2026-10-28):** built and tested with a fake Paymob (d91914f, 3fe3c9e, 1352e2c, 23df92f + screens). SQL S-7 and S-7b applied by the agent with the owner's permission (D59, D60; 37 migrations). Real test-mode sign-up waits for the Paymob dashboard: link a monthly plan on `/admin/billing`, then sign up from the guardian invoices page with the test card. Open: OQ-R2..R5.
- **2026-10-28 (cont.):** Impeccable installed (D62, project scope, no hooks). S-02 done (14af707, a6504f9) and S-03 done (4b24f54, 5080601); SQL S-2/S-3 applied (D63, 39 migrations). **Next:** S-06 (SQL S-4, not financial), then S-07 (queries first), S-12 (S-5 FINANCIAL, owner OK), S-13 (S-6 FINANCIAL, owner OK).
- **2026-10-28 (cont. 2):** S-06 done (4fec4ba; SQL S-4 applied, D64). **Next:** S-12 (SQL S-5, FINANCIAL), S-13 (SQL S-6, FINANCIAL) and S-07 (attendance/credit queries) all need the owner's OK first.
- **2026-10-28 (cont. 3):** S-12 done (ee75a04) and S-13 done (b6ed2db, 32fbd33); SQL S-5/S-6 approved as shown and applied (D65, 42 migrations). **Next:** S-07 (roster changes: the owner OKs the attendance/credit queries first), S-14 Stitch track; open: OQ-R2..R5, OQ-S13-1. Refund and renewal still need one Paymob test-mode run once the dashboard is back.
- **2026-10-28 (G1 A1):** hydration fix in the subjects table + whole-app scan test (`table-whitespace.test.ts`).
- **2026-10-28 (G1 A2):** payment audit event texts (ar/en) for all 11 types from one list; dynamic-key test over every template t() call.
- **2026-10-28 (G1 A3):** attendance page titles (student, guardian, teacher) use string keys; key test demands string leaves.
- **2026-10-28 (G1 A4):** contrast: element CSS moved into `@layer base` (utilities like text-on-primary now win on links); outline/emerald/success/danger tokens darkened to AA; contrast test over all token pairs and class lists.
- **2026-10-28 (G1 A5):** shared BadgeProvider in the root layout: server-computed first count, 0 badge requests on navigation, one 60 s visible-only poll with jitter/backoff; route returns only the count.
- **2026-10-28 (G1 A6):** automatic renewal for payers behind `FEATURE_AUTO_RENEWAL` (OFF by default): panel + data hidden on guardian/student invoices, sign-up API 404.
- **2026-10-28 (G1 A7):** Admin home lists the whole day's sessions (the `take: 8` cap hid later ones and cut the totals); D7 kept, the teacher indicators page now says a session counts after its end.
- **2026-10-28 (L2a):** the 3.9 MB Material Symbols icon font replaced by bundled Lucide SVG icons (owner choice); typed icon names.
- **2026-10-28 (L2b):** sidebar/shell links no longer prefetch (29 requests per Admin page load → 0; avoids the 120/min 429).
- **2026-10-28 (L2c):** teacher, student and Admin homes start their independent queries together (fewer sequential round trips to the remote DB).
- **2026-10-28 (L2d):** the root layout streams the badge count (no await): TTFB back to ~25 ms.
- **2026-10-28 (L1/L3/L4):** latency measured (scripts/perf), `docs/specs/dev-tunnel.md` written with the before/after table; most slowness = the PC's local network speed + the ngrok free tunnel; dev must not go through the tunnel.
- **2026-10-29 (branch close, partial):** G1 A1–A7 and L1–L4 committed (b5d7334 … e6c6182). tsc 0, lint 0 (2026-10-28 run). The full test suite was STOPPED by the machine's low-memory guard before writing results (no full-suite number); each item's affected suites passed at its commit. Seed academy compared before/after: 39 tables unchanged. The stopped run left one per-run test academy pair (2 academies, 20 demo_test_* users), removal waits for the owner's OK. Not run yet: npm run build (final), prisma migrate status, new branch. **Waiting for the owner's approval.** Next (owner, 2026-10-29): payer refund REQUEST (student / adult student / guardian ask, Admin approves, then the existing refund flow); check the auto-renewal cancel matches a Netflix-style flow from the first month; USD payments through Paymob with USD currency on the same integration keys (D74). Owner turns auto-renewal ON for testing with `FEATURE_AUTO_RENEWAL=true` in .env (all data and Paymob are test mode).
- **2026-10-29 (branch closed):** full suite 88/88 suites, 739/739 tests (exit 0, 30 min); seed academy unchanged (39 tables, row counts + id fingerprints before/after), 0 test academies and 0 demo_test users left; `npx tsc --noEmit` 0, `npm run lint` 0, `npm run build` 0, `prisma migrate status` up to date (42). Work continues on branch `phase9-rest`. **Waiting:** S-07 (the owner OKs the attendance/credit queries first), S-14 Stitch track, payer refund request + Netflix-style cancel check + USD via Paymob (D74), the Paymob test-mode run for refunds and renewal (owner turns on FEATURE_AUTO_RENEWAL), open questions OQ-R2..R5 and OQ-S13-1, D73 to confirm.
- **2026-10-29 (S-15, branch phase9-rest):** payer refund request done: the guardian or adult student asks (no reason, no sessions), the Admin rejects with a reason or refunds through the existing form linked to the request; payer told in-app + WhatsApp. SQL S-8 approved as shown and applied (D76, 43 migrations).
- **2026-10-29 (S-07, branch phase9-rest):** roster changes done: GROUP-only removal under a session lock (blocked by a submitted/approved report or settled attendance; last student allowed), reservation released, family told in-app + WhatsApp; a second student on a PRIVATE session refused; refund refusal lists the sessions that hold credit; complaints keep the roster of filing time (SQL S-9 applied, D77, 44 migrations).
- **2026-10-29 (S-14, branch phase9-rest):** the remaining old-style pages moved onto the Stitch kit, page by page (map in slices/S-14-stitch-map.md): Admin sessions, invoices, applications, payroll, people directory, teacher pages, family pages, application forms; navy banners and plain headings became PageHeader; real metric tiles on the sessions page; no logic change; Lucide icons kept (D71). Also fixed: the sidebar lit Dashboard on every Admin page. Checked on a production build in the browser (ar); Impeccable detector clean on every page. Note: restart `npm run dev` after a new migration.
- **Owner actions pending:** (S-1, S-1b, S-1c all applied — no migration waiting); OQ-14 and OQ-17; review SQL S-2..S-6; set `APP_PUBLIC_URL` to the ngrok URL (also needed for `next dev` through ngrok, M-3); Paymob dashboard callbacks (D23); "go" for Layer 2.
- **Rules:** no push/merge/rebase/DB reset; no migration applied without the OK; tests touch per-run test academies only; `.env` only the `APP_PUBLIC_URL` line.

## Current Active Task (2026-10-26, Session 5 continued on feature/whatsapp)

**Phase order (owner, 2026-10-26):** Phase 8 (testing & launch) runs BEFORE Phase 9. Phase 9 is planned only (phase-09 "Plan (draft)", owner questions open); UI-heavy Playwright journeys wait until after the Phase 9 redesign.

**Session 5 outcome (2026-10-26):** (a) Reports wrap-up, (b) Phase 6 slices, (c) Phase 7, lateness rules, (d) OWASP pass and the owner follow-ups (WhatsApp platform join links, complaint/announcement rules, security headers, dependency upgrades) are done; static checks and builds green; tests deferred to the final phase (`test-backlog.md`). Committed after the owner's OK as small commits on `feature/whatsapp` (the earlier WIP backup commit is kept on branch `backup/wip-a36b92a`). Not pushed, not merged.

**Working mode (owner, 2026-10-26):** phases in order (a) Reports wrap-up → (b) Phase 6 slices A0–A5, B, C, D → (c) Phase 7 → (d) OWASP pass (`docs/specs/security-review.md`). Do not stop except for an OPEN/undefined rule, a financial/attendance table change (show SQL, wait), a destructive action or anything out of scope. **NO commits until the whole session is finished** (then: `git status` + `git diff --stat` + a commit plan, wait for OK). No stash/reset/checkout. After each phase: `git diff` + untracked list saved as a .patch in the session scratchpad. Full `npm run build` only when the owner stops `next dev` (once per phase); meanwhile lint + scratch-config typecheck. Out: WhatsApp live test, Phase 9, E/F, 6b, USD, card-not-present auto-renewal (D44). Owner decisions of 2026-10-26: phase-07 spec § "Owner decisions (2026-10-26)".

- **Done before this message (uncommitted):** DB wipe + hardening H1–H7/H9 (committed fd0f44e/168f550); new seed `prisma/seed-demo.ts` run on dev (diff reviewed by the owner); student dashboard/report-link fixes (3c/3d).
- **(a) Reports — done, uncommitted:** September monthly report moved to October (1 row); missing-monthly-report teacher card + `MONTHLY_REPORT_MISSING` Admin flag (migration `20261026120000_teacher_flags_monthly_missing`, owner-applied); 7-day edit window CONFIRMED; evaluation "mandatory" wording fixed in specs. Details: phase-05 § "2026-10-26 — Monthly reports wrap-up".
- **(b) Phase 6 — done, uncommitted:** A0–A5, B1–B5, C (C1/C3/C6/C7; C2/C4/C5/C8 skipped with reasons; nothing measured), D. Migrations 130000/140000/150000 owner-applied; **`20261026160000_users_password_set_audit` (B4) waits for the owner to apply**. Two review passes (requesting-code-review), all Critical/Important findings fixed. Details: phase-06 § "2026-10-26 — Session 5 phase (b)". OPEN for the owner: minor student without a guardian has no finance access (strict rule); Paymob webhook URL is `/api/payments/paymob/webhook`. Patches: `docs/patches/`.
- **Owner answers 2026-10-26 (second message):** complaint categories set; strict finance rule kept (an Admin CAN still create a minor without a guardian — reported); webhook path `/api/payments/paymob/webhook`; overtime reversal OPEN with E/F/6b; announcement default expiry 3 days; `ALLOWED_ORIGINS` documented (`.env.example`, `docs/specs/deploy-checklist.md`). Patches now live outside the repo (session scratchpad `patches/`).
- **(c) Phase 7 — done, uncommitted:** announcements (WhatsApp via jobs + throttle + widget/history), complaints (Admin/Supervisor-only visibility), link click timeline (complaint detail + report queue), evaluation summaries, post-session prompt card. Migration **`20261026170000_phase7_announcements_complaints` — owner to apply.** Review fixes applied. Details: phase-07 log.
- **Lateness rules — done, uncommitted:** T+5 teacher WhatsApp reminder, T+10 Admin alert (`lib/config/lateness.ts`). The worker had nothing for late starts before.
- **(d) OWASP pass — done:** `docs/specs/security-review.md` (Top 10:2025). Top owner actions: upgrade `next` ≥ 16.4.3 (critical advisories), the WhatsApp start link decision, security headers.
- **Owner follow-ups 2026-10-26 (after the Phase 7 report) — done, uncommitted:** WhatsApp messages carry the platform join URL, never a Zoom link; complaints "another participant in this session" (unnamed); announcements exclude Admin/Supervisor + Admin-only "no announcements" flag + max 2 per rolling 24 h; monthly-report timing CONFIRMED; baseline security headers. Migrations **`20261026180000_users_announcements_opt_out` and `20261026190000_complaints_unnamed_participant` — owner to apply.** Dependency upgrades (next, prisma, zod) run one at a time after dev is stopped. Details: phase-07 § "Owner follow-ups".
- **Follow-up migrations applied by the owner; dependency upgrades done** (next 16.4.3, prisma 7.10.1, zod 4.6.7 — each tsc/lint/build exit 0; `npm audit`: 1 moderate `fast-uri`).
- **Owner decisions after the upgrades (2026-10-26):** commits split per the commit plan (Option B, safety branch `backup/wip-a36b92a`, dependency upgrades in one commit); "2 announcements per day" = rolling 24 hours (CONFIRMED); npm install-scripts note + `fast-uri` deferral recorded in `deploy-checklist.md` §2b.
- **Owner decisions (2026-10-26, Phase 8 session):** (1) Phase 9 item 9.13 roster changes after scheduling CONFIRMED (add/remove on GROUP sessions, removal releases the reservation, PRIVATE = cancel; removal blocked once a report is SUBMITTED/APPROVED; subscription cancel/reduce lists affected reservations first) — documented only. (2) INT-EXP-08 option (a) CONFIRMED: late settlement against a still-ACTIVE package outside its period deducts into the negative + `BALANCE_NEGATIVE`; only "no ACTIVE package at all" = `SETTLED_WITHOUT_SUBSCRIPTION`; teacher always paid — code fixed in `settlement-seam.ts`.
- **Phase 8 session 1 (2026-10-26):** stale tests fixed without weakening any rule; leftover test data cleaned (owner GO; seed unchanged); console WhatsApp provider + `APP_PUBLIC_URL`; Layer 1 full-cycle test; phase audit (every checklist marked done/partial/obsolete/missing); risk-ranked coverage matrix and OWASP tests. **Full suite 41 suites / 465 tests, all passing (dev stopped).** Real defects fixed: credentials-in-URL, 500s on malformed ids, payroll overflow 500, cross-academy subject list, origin error code, evaluations 201, complaint siblings, INT-EXP-08. Not covered: UI/RTL journeys, timezone display, real Paymob/OpenWA, operations — see phase-08 "Phase 8 session 1 result".
- **Code-review slices (2026-10-27, uncommitted):** #1 late-start dedup per teacher, #4 announcement cap counts accepted only, #5 dashboard flag counts split, #6 monthly scan batched — all test-first and green; #3 (announcement scheduling) and #8 (origin checks) wait for the owner's OK on the plan; #7/#9/#10 recorded as tech debt TD-07/09/10.
- **Next:** owner answers Phase 9 questions (Q1–Q16) and the open Phase 8 items (X-Powered-By, Paymob test-mode run, E2E accounts); Layer 2 real payment only when the owner says; WhatsApp live test stays last (done by the owner 2026-10-29, D79).

### Pending for the next CONTEXT revision (10th)

1. §7.7, §9 "Other report-related rules", decisions table row "Student evaluation MANDATORY": evaluations are OPTIONAL for students and guardians; in-app non-blocking prompt after COMPLETED, no WhatsApp; mandatory = the teacher's session report and monthly report (owner, 2026-10-26).
2. Decisions table "Monthly report teacher edit window = 7 days": PROPOSAL → CONFIRMED (owner, 2026-10-26).
3. Monthly report missing: in-app teacher card + `MONTHLY_REPORT_MISSING` Admin flag (timing CONFIRMED 2026-10-26: reminders 1st/3rd, flag from the 4th); money penalty OPEN.
11. Settlement fallback (owner, 2026-10-26): an attended session always settles; with no package covering the date, deduct from the student's ACTIVE package even into the negative + Admin flag; only "no ACTIVE package at all" settles without a deduction; the teacher is always paid (CONTEXT §7 wording to make explicit).
4. Announcements (Admin + Supervisor → everyone, WhatsApp + in-app copy), complaints (concerned party never sees; NEW → IN_PROGRESS → RESOLVED), evaluation summaries (Admin + Supervisor only) — phase-07 § "Owner decisions (2026-10-26)". OPEN: announcement opt-out, max frequency.
5. Teacher performance ANALYSIS → Phase 9 (9.5).
6. Teacher late start (owner, 2026-10-26, final): T+5 WhatsApp reminder to the assigned teacher, T+10 Admin alert (named constants), only SCHEDULED sessions, based on platform link clicks; punctuality METRIC + threshold OPEN (Phase 9).
7. Complaint categories (Teaching quality / Behaviour / Punctuality / Technical / Billing / Other); announcement default in-app expiry 3 days.
8. WhatsApp messages never carry a Zoom link — only the platform join URL, and only inside the join window (CONTEXT §6/§8 currently describe the start message "with the join link").
9. Complaints: students/guardians name only the teacher or choose an unnamed "another participant in this session"; teachers name roster students/guardians.
10. Announcements: recipients = teachers, students, guardians (not Admin/Supervisor); Admin-only per-user "no announcements" flag (self-service opt-out OPEN); max 2 per rolling 24 h.
12. §6 notification chain + §21.6 (owner, 2026-10-27, D4/D28): the "about 2 hours before" reminder is REPLACED by a reminder when the join window opens (Admin setting, default 30 min, range 5–120) with the platform join link; the start message stays; the "15" join-window figure is now the setting. Teacher join button opens the host link when stored (D32).

## Previous Task (2026-10-25, Session 5 on feature/whatsapp)

**Part 1 — WhatsApp slices (d)+(e): implemented, not verified** (tsc/lint/build exit 0; tests deferred, backlog WA-01..12). Fixed the OpenWA adapter (wrong endpoint — every send failed; chat-id format; international numbers), added a non-production recipient allowlist, worker retry/backoff/stale-job recovery, the signed delivery webhook, Admin health check, Admin individual messages, the wa.me link from AcademySettings. Live send skipped (OpenWA not running). **Owner steps:** apply migration `20261026000000_whatsapp_delivery_admin_messages`; clean the duplicated `OPENWA_API_KEY`/`OPENWA_SESSION_ID` lines in `.env`; register the webhook manually (phase-06 § "Session 5 Part 1"); run the live test.
**Part 2 — docs only:** phase-09 items 9.11 (teacher daily WhatsApp schedule) and 9.12.
**Part 3 — Stage 2 plan written** (phase-06 § "Session 5"; review link `review-session4.md`). **STOPPED for the owner's "approved"** — no payment/security code before it. Next on approval: A0 seed/settings cleanup → A1 Paymob webhook → A2–A5 → B1–B5 → C → D.

## Previous Task (2026-10-25, Session 4 on fix/session-reports-ui)

Item 1 fixed (report form rejected legacy-id sessions — Zod 4 strict uuid; ids now `z.guid()`). Item 2 implemented: a session becomes COMPLETED in the same transaction as the report that completes its roster (owner decision; no ledger effect). No new migration. Static checks green; tests deferred (backlog RF-01..RF-04, SC-01..SC-08). Owner to confirm: "submitted" = any report row (a rejected report counts).

## Previous Task (2026-10-25, fix/session-reports-ui)

Owner findings fixed on branch `fix/session-reports-ui` (log: phase-06 § "2026-10-25 — fix/session-reports-ui"): teacher roster report buttons, student session-reports page + evaluations, localized class-remark labels, Cloudinary private storage. Static checks green; tests deferred (backlog SR-/ST-/CR-/CL- IDs). **Owner steps:** apply migration `20261025000000_cloudinary_storage_columns`; decide the session `COMPLETED` transition rule (OPEN — not defined in CONTEXT); decide what happens to the 4 legacy Supabase attachment rows (demo).

## Current Active Task (2026-10-24, Session 3)

**Session 3 — Payment audit, evaluations, notification bell, WhatsApp channel, manual-payment hide** (owner-approved mission; runs on `feature/phase-5`; plan in `docs/specs/phase-06-financial-management.md` § "Session 3"). Automated tests NOT run (owner authorizes the loop separately; per-slice test debt is appended to `docs/specs/test-backlog.md`). Verification = `npx tsc --noEmit`, `npm run lint`, `npm run build` + the owner's browser manual checks. New migrations are FILE-ONLY until the owner applies them (DIRECT_URL). Owner decisions locked for this session: evaluations student+guardian (1–5 + optional comment, one per (session, author) incl. group sessions, 24 h edit lock, teacher NEVER sees it, Admin+Supervisor read); payment audit append-only (Admin-only report; cancelled/refunded producers arrive with Phase 6b); manual payment hidden from UI only (hide-set: proof upload + admin confirm + proof review; Admin Invoices nav/invoice creation/gateway Pay-now STAY; APIs "dormant but reachable"); WhatsApp full channel via OpenWA (design STOP before code); site wa.me link from AcademySettings (initial 01060814239, Admin-editable, never hardcoded). Roster slice (f) BLOCKED on the owner's page name — read-only SQL confirmed no session lacks roster rows, so it is not a data problem; roster code frozen meanwhile.

Slice order: STEP 0 test-backlog (committed) → docs → (a) payment audit + hide [DONE 2026-10-24: migration 20261024000000 CREATED/NOT APPLIED; tsc/lint/build exit 0] → (b) evaluations [DONE 2026-10-24: migration 20261024100000 CREATED/NOT APPLIED; teacher-never-sees grep-verified; tsc/lint/build exit 0] → (c) bell + teacher-report finding [DONE 2026-10-24: migration 20261024200000 CREATED/NOT APPLIED; item B = display bug fixed, rule untouched] → (d) WhatsApp design [DESIGN COMPLETE — STOPPED for owner approval before code] → (e) env/docs → (f) roster.

**(Preceding entry — Session 2, 2026-10-20.)**

**Session 2 — Payment security, billing, and subscriptions** (Phase A + Phase B handoff in `docs/Prompt.md`; runs on `feature/phase-5` after the Session 1 pass). NO automated tests (owner authorizes separately; Session 2 plan staged in `docs/specs/test-plan-session2.md`); typecheck/lint/build run once at the end of Phase B.

Session 2 implementation status (all **implemented, not verified** — code inspection only):
- Webhook atomicity/idempotency: `webhook_events` claim inside the settlement transaction (`lib/payments/settlement.ts`); duplicate events → `already_processed`; redacted allowlisted payload storage; failed/unmatched events recorded IGNORED/UNMATCHED; pre-migration behavior preserved via `isPhase6bReady()`.
- Checkout concurrency: `POST /api/invoices/[id]/checkout` claims the invoice row in ONE transaction; deterministic attempt keys (`invoice:{id}:v{n}`); URL reuse < 50 min; in-flight attempts answer `409 CHECKOUT_IN_PROGRESS`; stale attempts failed before takeover.
- Paymob env naming: `.env.example` aligned to the real implementation (`PAYMOB_API_URL`, `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID_EGP`, `PAYMOB_IFRAME_ID_EGP`, `PAYMOB_HMAC_SECRET`); CONTEXT §17 updated.
- Exchange-rate snapshots: invoice creation selects the rate server-side from `ExchangeRates` (client-supplied rate removed from `invoiceCreateSchema`).
- Monthly credit EXPIRY worker: `lib/worker/credits.ts` wired into the worker tick; serializable per-subscription processing; reservations survive period end; terminal status finalized once.
- Billing UI: Admin-only `/admin/billing` (plans CRUD-lite, exchange rates, pay-per-session config) with the migration-pending banner; ADMIN nav only.
- Reports test suite reconciled to submit-time delivery (3 obsolete approval-notice tests updated; not run).
- BLOCKED (owner decision / provider contract): annual monthly credit grants, Paymob renewal-webhook parsing, failed-renewal grace lifecycle, Dodo-vs-Xpay.

(Preceding entry — Session 1, 2026-10-18.)

**Session 1 — Reports (session + monthly), report languages, role dashboards, UI/UX** (owner mission brief; runs on `feature/phase-5` after the Phase 5/6 completion session). Order: docs → fake-messaging removal → report languages → submit-time visibility/delivery + rejection counter + Admin session-detail page → monthly report → dashboards (Teacher, Guardian, Student, Student-without-guardian) with the Stitch "Academic Precision" UI/UX applied. **NO tests this session** (owner authorizes the test loop separately; plan staged in `docs/specs/test-plan-session1.md`): everything is reported "implemented, not verified"; only the owner verifies in the browser. Finance (Paymob webhook, plans, subscriptions, renewal, expiry) is Session 2 — out of scope here except the student-with-guardian finance wall. Phase 9 items (9.9 timezone-by-country, 9.10 join window 30 minutes) are owner decisions scheduled for Phase 9, NOT built now.

Session 1 implementation status:
- Student finance wall server-side enforcement: `requireStudentFinanceAccess` actively enforced in `POST /api/invoices/[id]/checkout`, `POST /api/invoices/[id]/proofs`, and `app/[locale]/student/invoices/page.tsx` (returns 403 Forbidden / redirects if student has a linked guardian).
- Test plan document: `docs/specs/test-plan-session1.md` completed covering Unit, Integration (real test DB), and E2E (Playwright) layers.
- Static checks: TypeScript clean (`npx tsc --noEmit` exit 0).

(Preceding entry — same date.) Phase 5 completion + Phase 6 implementation executed in one session on `feature/phase-5` (owner-authorized "implement first, test after"). **Next: the test loop** (jest unit + real-Postgres integration suites incl. the new settlement tests, then E2E), then the owner's browser review. See phase-05/06 specs for the detailed 2026-10-18 execution logs.

Known-error fixes (verified against the dev DB):
- Outage requests: migration WAS applied; the 409 came from a forever-cached negative capability check — now self-healing.
- Worker "Invalid time value": demo seed wrote legacy recurrence-rule keys; seed fixed, 4 demo rows repaired, worker validates + isolates per-series failures.
- `MISSING_MESSAGE dashboard.student.actions.*`: keys added (ar/en).
- `NEXTAUTH_URL` added to `.env`/`.env.example`.

Phase 6 money surfaces (all ADMIN-only server-side; supervisor never receives amounts): settlement seam, overtime review, teacher rates, payroll adjustments/disbursements, invoice create/confirm/proof upload/review. Browser redirects never settle an invoice — signed webhook or explicit Admin confirmation only.

(Older entry follows.)

**Phase 4 (Live Learning via manual Zoom links) is implemented and verified — awaiting the owner's closing steps.** Everything from the 2026-10-12 gap review is built: 15-minute join window (config constant, Admin/Supervisor exempt) in the redirect and the role UIs; click-log failure isolation; 30/min per-user join rate limit; `?host=1` host-link variant (assigned teacher/Admin/Supervisor only, students/guardians get the generic 404); dedicated audited `PATCH /api/sessions/:id/link` plus the same audit on the general PATCH; series "apply link to upcoming" (`PATCH /api/sessions/recurrences/:id/link`) touching only future non-cancelled sessions and the recurrence rule; same-link overlap warnings (save-time + admin list, never blocking); role session pages rebuilt with i18n/RTL, window-aware buttons, teacher today's classes with a Zoom button beside each student, per-child guardian view, and loading/error routes. The new tests exposed and fixed a latent Phase 3 bug (operator joins 404'd — `OR: [{}]` matches nothing in Prisma's query compiler). Verification 2026-10-13 from `webapp/`: `prisma validate` valid; `typecheck` clean; `lint` clean; `npm test` 12 suites / 149 tests; `npm run build` succeeds. **Owner to do:** (1) apply migration `20261012000000_phase4_link_audit` from `webapp/` (`npx prisma migrate deploy`, DIRECT_URL) — until then audit writes and the audit test assertions stay deactivated with a visible warning; (2) run the manual test of the join/link flows, then close Phase 4. Next after closure: Phase 5 (session reports & attendance review of the early-built reminder/red-mark chain) and Phase 6 settlement handoff.

Verification on 2026-10-05: `webapp` typecheck and ESLint pass. The initial Jest run exposed a concurrent approval timeout, two application tests receiving `400` instead of the expected honeypot/rate-limit success, and an empty `lib/request.test.ts`; these were recorded as integration/test follow-ups.

Verification on 2026-10-06: Prisma client generation and schema validation pass after adding the initial payment models; `webapp` typecheck and ESLint pass; focused Paymob tests pass (3/3). No migration or seed command was run.

Focused verification on 2026-10-06: from `webapp`, `npm run typecheck`, `npm run lint`, `npx prisma validate`, `npm run build`, and the Paymob Jest suite (3/3) pass. The full Jest suite was not rerun in this review; its previously recorded failures remain open and are unrelated to the payment slice. No migration or seed command was run.

Foundation/application verification on 2026-10-06: full Jest now passes (`4` suites, `33` tests) after allowing filled honeypots to reach the route's silent fake-success branch, adding request helper tests, and giving the deliberately multi-round concurrent provisioning test a suitable timeout. Jest still reports open handles after completion; the suite exits successfully, so handle cleanup remains a test-harness follow-up. `npm run typecheck` and `npm run lint` also pass after these changes.

Phase 1 implementation pass on 2026-10-06: proxy now enforces the `must_change_password` gate before protected localized routes, in addition to DAL/server checks. A stray test-file token was removed; the full Jest suite remains green at 33/33, and Prisma validation, typecheck, and lint pass. Dedicated Auth.js/RBAC integration coverage and seed/migration execution remain open.

Owner status clarification on 2026-10-06: phases are closed only after their documented requirements, migrations, authorization boundaries, tests, and review are actually verified. The current repository evidence does not support marking all prior phases complete: Phases 1–2 still have recorded verification/integration gaps, Phases 3–5 and 7–8 have not been implemented as complete slices, and Phase 6 remains in progress.

Documentation reconciliation on 2026-10-06: phase specifications now explicitly record the current gaps and Context alignment. Supervisor is operational-only without money or Admin/Supervisor-management permissions; manual Zoom links and optional click evidence are non-authoritative; reports are per student and approval-gated; Paymob is MVP scope rather than deferred. No implementation status was promoted to complete by this documentation pass.

Implementation update on 2026-10-06: added the initial Phase 3 Prisma session slice (`Session`, `SessionStudent`, `SessionJoinClick`, status/type/attendance enums, manual Zoom link fields, replacement/recurrence metadata, and restrictive relations). `npx prisma validate` and `npm run typecheck` pass; no migration was generated or applied.

Development database reset and seed verification on 2026-10-06: after explicit owner confirmation, `prisma migrate reset --force` rebuilt the confirmed development database and applied all four migrations. Base seed created the academy/Admin from environment-provided credentials; the demo seed populated 1 academy, 5 users (Admin, Supervisor, Guardian, Student, Teacher), 5 subjects, linked profiles, 1 teacher-subject assignment, 1 subscription, 1 subscription-ledger entry, 1 pending invoice, 1 payment attempt, 1 session, 1 session-student row, 1 join-click audit row, and 1 application. No production database was targeted.

Final Phase 1 closure on 2026-10-06: added focused Auth.js/RBAC coverage for username-only authentication, inactive users, username+IP throttling, forced-password gates, Supervisor operational boundaries, and proxy redirects. Added explicit Prisma client/pool cleanup for integration suites and hardened provisioning-test cleanup for stale development records. Migration status and Prisma validation pass; typecheck, lint, full Jest with `--detectOpenHandles` (`5` suites/`40` tests), and production build pass. Phase 1 is Complete. Playwright journeys and shared rate-limit infrastructure remain Phase 8/deferred scope.

Post-closure auth fix on 2026-10-06: fixed the forced-password redirect loop caused by a stale Auth.js JWT after the password update; the change-password form now refreshes the credentials session before redirecting to the role dashboard. Added a request-level in-memory limiter in `proxy.ts` for dynamic page and API requests (120 requests per IP per minute), while endpoint-specific limiters remain in place.

Role dashboard data pass on 2026-10-06: replaced the Supervisor placeholder cards with academy-scoped application status counts, active profile counts, active subject count, and a recent application table. Admin now fetches open applications and active profile/subject totals; Teacher fetches assigned subjects and upcoming sessions with enrolled students; Student fetches upcoming session attendance rows; Guardian fetches linked children, upcoming sessions, and remaining sessions computed from active subscription ledger entries. Reports, homework, salary history, and other features without models remain explicitly unavailable until their documented phases add the required schema.

Phase 2 control-surface pass on 2026-10-06: retained `ADMIN` as the internal full-control role and presented it as SuperAdmin in the UI. Added academy-scoped SuperAdmin CRUD for Admin/Supervisor accounts with direct privileged provisioning, activation/deactivation, self-lockout protection, and last-active-SuperAdmin protection. Fixed Supervisor application actions by allowing the already-authorized operational `/admin/applications` routes through the proxy. Added centralized dashboard status/metric tokens and metrics-first SuperAdmin/Supervisor presentation. Educational profile CRUD and Teacher–Subject relationship management remain open.

Phase 2 subject CRUD slice on 2026-10-06: added academy-scoped Subject creation, update, activation/deactivation, duplicate-slug conflict handling, localized Admin UI, and management validation tests. Student/guardian/teacher CRUD and Teacher–Subject relationship management remain open.

Phase 2 profile/relationship pass on 2026-10-06: added academy-scoped Student, Guardian, and Teacher CRUD surfaces with temporary-password account creation and safe activation/deactivation, guarded Guardian–Student linking, duplicate-protected Teacher–Subject assignment with UI, and SessionStudent enrollment APIs with academy/subject/unique-pair safeguards. Management Zod schemas, typecheck, lint, build, and focused validation tests pass. Enrollment management UI and database-backed authorization/relationship tests remain.

Brand alignment pass on 2026-10-06: reconciled the Context with the supplied logo variations, clear-space rule, 60/30/10 color guidance, and typography guidance. Added nullable logo-variation slots in site configuration and removed the code-drawn mihrab fallback; approved brand exports remain required before real logo assets are wired.

## 2026-10-07 Phase 3 review + continuation

- [VERIFIED] Review of the uncommitted Phase 3 work produced a 30-item findings table (R1–R30). The owner approved: Admin PAUSED flag = UI + WhatsApp, replacement releases source reservations, R1 period fix as a dependency-only change to `lib/payments/settlement.ts`, worker via `instrumentation.ts`, dedicated `feature/phase-3` branch.
- [VERIFIED] Prior uncommitted work secured in logical commits on `feature/phase-3`; baseline recorded (validate/typecheck/lint/test/build).
- [VERIFIED] R1: `settlePaidInvoice` sets `periodStartsAt`/`periodEndsAt` (monthly and annual = one-month window; pay-per-session = none) via `lib/credits/period.ts`; seed subscriptions now carry periods, a ledger-consistent reservation, and notification jobs.
- [VERIFIED] Migrations applied to the development database and verified directly: `phase3_session_reservations`, `phase3_integrity` (edited before apply: nullable `notification_jobs.session_id`, unique `dedup_key`), `phase3_worker_support` (TeacherFlags). Partial unique indexes, CHECKs, reservation status-consistency CHECK, append-only trigger on `subscription_ledger`, and enums `CONSUMED`/`EXPIRY`/`ANNUAL_PLAN` confirmed in the DB.
- [VERIFIED] R9: weekly generation is DST-safe (same LOCAL wall clock in `Session.timezone` converted to UTC; the `+7*24h` addition is gone). R5: a failed week rolls back atomically and pauses the series. R6/R7/R21: idempotent cancellation, pending-job cancellation on cancel, reminder-job moves on reschedule, replacement releases the missed source's reservations.
- [VERIFIED] R22/R23/R24: approval route uses `getMessagingProvider()`, OpenWA reads env at call time, timezone-aware Arabic messages, redacted credential-failure rows. R10/R17/R18: https-only Zoom URLs, join route requires SCHEDULED, update schema allows only SCHEDULED→CANCELLED. R26: viewer-timezone display on the four session pages. R27/R28/R16: change-request review API + admin queue, admin recurring-series UI (created/pending weeks, PAUSED, reschedule, filters), student/guardian join links via the authorized redirect.
- [VERIFIED] Worker: `instrumentation.ts` → `lib/worker/start.ts` (60s DB polling, no Redis): due jobs (idempotent `dedup_key` claim), session reminder/start via `MessagingProvider`, late-report reminders T+0/T+15 + LATE_REPORT flag at T+30, series continuation when credit exists (14-day horizon, unique `(series, week_index)`).
- [VERIFIED] Final checks from `webapp/`: `npx prisma validate` valid; `npx prisma migrate status` up to date (8 migrations); `npm run typecheck` clean; `npm run lint` clean; `npm test` 8 suites / 71 tests passing with a clean exit (no open handles); `npm run build` succeeds (Next.js 16.3.7).
- [VERIFIED] Database-backed tests (`__tests__/api/sessions.test.ts`, `__tests__/worker/scheduling-worker.test.ts`) cover the 12 required scenarios plus review regressions (concurrent last-credit booking, group rollback, series cap/pause/resume, duplicate-week guard, double cancel, replacement, cross-academy/role, teacher request-only, Zoom exposure, status transitions, https, reschedule job moves, consumption order, re-reserve flip, R1 settlement idempotency). Cleanup deletes only per-run `demo_test_*` academies; `subscription_ledger` cleanup uses a transaction-scoped trigger disable (never disabled globally).
- [OPEN/DEFERRED — out of Phase 3 scope]: settlement/CONSUMED writes (Phase 5/6), monthly EXPIRY writer + annual-plan monthly-grant wiring (Phase 6b/0), payroll append-only trigger (Phase 0/6), full NotificationLog audit store (Phase 0/5), failed-send retry/backoff (accepted MVP gap), Playwright E2E journeys (Phase 8).

## 2026-10-13 Phase 4 implementation + verification

- [VERIFIED] Gap review first (`review-before-phase-04.md`): redirect core, URL validation, host-link filtering, and click logging already existed from Phase 3; only the gaps were built.
- [VERIFIED] Join window (T-15min → scheduled end, `JOIN_OPENS_BEFORE_START_MINUTES` config constant; Admin/Supervisor exempt) in `GET /api/sessions/[id]/join` and window-aware UI controls (`SessionJoinLink`) so users never land on the JSON 403.
- [VERIFIED] Click-log isolation: failed insert logs without the link and never blocks the redirect; 30/min per-user join rate limit (429 RATE_LIMITED); `?host=1` variant for the assigned teacher/Admin/Supervisor only (students/guardians get the generic 404).
- [VERIFIED] Audited link editing: `PATCH /api/sessions/[id]/link` + the same audit on the general PATCH; series apply `PATCH /api/sessions/recurrences/[id]/link` updates only future non-cancelled sessions and the recurrence rule (worker weeks inherit); overlap warnings (`ZOOM_LINK_OVERLAP`) returned at save time and shown in the admin list — never a block.
- [VERIFIED] Role UIs: teacher today's classes (viewer-timezone day) with a Zoom button beside each student + host-start; student + per-child guardian views; admin link editor + series apply + overlap chips; localized statuses/types; loading/error routes; i18n ar/en + RTL.
- [FOUND+FIXED] Latent Phase 3 bug surfaced by the new matrix tests: operator joins always 404'd because `OR: [...(operator ? [{}] : [])]` matches nothing in Prisma's query compiler — fixed with the list route's top-level conditional-spread scoping. Scenario 11 in `sessions.test.ts` moved its join-eligible sessions into the window (commented) to keep testing authorization under the CONFIRMED window contract.
- [VERIFIED] Final checks from `webapp/`: `npx prisma validate` valid; `npm run typecheck` clean; `npm run lint` clean; `npm test` 12 suites / 149 tests green (baseline 10/111 — +38); `npm run build` compiles successfully.
- [OPEN — owner] Migration `20261012000000_phase4_link_audit` (SessionLinkAudits, URL-less, source CHECK, RESTRICT FKs, no append-only trigger by design — database-schema.md §11) is generated but NOT applied. Until applied: audit writes are skipped with a visible warning (`lib/scheduling/link-audit.ts`), audit test assertions deactivate with a `[phase4-test] PENDING MIGRATION` notice, and gated cleanup in the test fixtures + `db:clear:demo` keeps working. After applying, re-run `npm test` to see the audit assertions activate.
- [OPEN — owner] Manual test of the join/link flows, then close Phase 4.

## Action Items

- [ ] Rotate any exposed secrets before real data is stored; no Zoom API secrets are required.
- [x] Confirm `NEXTAUTH_SECRET` is configured; `JWT_SECRET` is not used because authentication is Auth.js only. *(audit 2026-10-26: set in the dev `.env`; production value = deploy checklist.)*
- [x] Decide the timed-notification scheduler: database-polling worker confirmed (CONTEXT §10, 2026-10-06); implemented in Phase 3 via `instrumentation.ts` (no Redis/BullMQ).
- [x] Confirm Supabase as the final Postgres host: Confirmed.
- [x] Ensure `.env` is in `.gitignore` and create `.env.example` with variable names only.
- [x] Align context/spec documentation with external Zoom links, no video recordings, and teacher mobile dashboard requirements.
- [x] Update payroll rule: Admin/Supervisor-approved teacher report triggers scheduled-duration hourly credit and student deduction in one transaction; submission alone has no financial effect.
- [x] Remove Zoom event, attendance threshold, overlap-billing, recording, and reconciliation requirements from the documentation.
- [x] Confirm application fields (FINAL, 2026-10-03) and TeacherRates design (effective-dated table, Phase 6). Still open: login identifier (username PROPOSAL), report values, attachment cap, rounding, zero-session mechanism.
- [x] Confirm unified immutable Reports: Teacher + Student + Session FKs; `SUBMITTED → REJECTED → SUBMITTED` or `APPROVED → ARCHIVED`; Admin/Supervisor approval gates settlement; no revision/version table.
- [x] Confirm SessionStudents is the persisted attendance source; evaluations are separate and missing evaluation is not absence.
- [x] Decide whether student evaluation is mandatory after every completed session: MANDATORY, filled by the student (owner, 2026-10-07 — CONTEXT §7.7); Phase 7 scope. **Superseded 2026-10-26: OPTIONAL** (see "Pending for the next CONTEXT revision").
- [x] Confirm the development database before applying `20261004000000_phase2_profiles`. *(Resolved: applied during the confirmed 2026-10-06 reset.)*

## 2026-10-03 Confirmed owner decisions (all marked CONFIRMED in CONTEXT.md §7 and the phase-02 spec)

1. **Application fields (FINAL):** Guardian: `full_name`, `phone_whatsapp`, `email` (optional), `timezone`, `preferred_language`, `children[] {name, age, subjects[]}`, `preferred_times` (optional), `notes` (optional). Student: `full_name`, `date_of_birth`, `phone_whatsapp`, `timezone`, `preferred_language`, `subjects[]`, `level`, `preferred_times` (optional), `notes` (optional); if under 18: `guardian_name`, `guardian_phone`, `guardian_relationship` (father|mother) required. Teacher: `full_name`, `phone_whatsapp`, `email` (optional), `timezone`, `preferred_language`, `subjects[]`, `years_experience`, `qualifications`, `available_times` (optional), `notes` (optional) — `expected_hourly_rate`/`currency` removed (pay agreed with Admin by human contact, entered by Admin later). Honeypot, size limit, per-IP rate limit kept.
2. **Provisioning:** every child gets their own username + temporary password; a guardian application with N children = 1 guardian user + N student users, created in ONE transaction (all or nothing) and idempotent.
3. **Guardian linking:** Admin links a student to an existing guardian or creates the guardian in the same approval step; manual adds from the dashboard any time (guardian, student, teacher, subject, another admin); credentials shown to Admin ONCE, delivery by WhatsApp later via `MessagingProvider` (fake provider only).
4. **Site config:** logo still being made and contact info comes later — clearly marked placeholders in a site config module; invent nothing (no claims, no prices).
5. **Database for tests:** NO Docker and NO separate test database — the owner's Supabase DB used directly (contains no real data). `db:seed:demo` (academy, admin, demo guardians/students/teachers; every demo username starts with `demo_`), `db:clear:demo` deletes ONLY `demo_*` records, tests create unique `demo_test_*` records and delete them afterwards. **Phase 6 exception (documented, implemented only in Phase 6):** after append-only ledgers exist, demo data can still be cleared with these guards: (1) only records linked to `demo_*` users/teachers; (2) only via the dedicated `db:clear:demo` script — the append-only trigger is NEVER dropped or disabled globally; (3) abort if any non-demo record references the same session/report/subscription; (4) explicit `--confirm` flag and print the counts first; (5) refuse to run when `NODE_ENV=production`.
6. **TeacherRates = effective-dated table** (`id, teacher_id, hourly_rate_minor, currency, effective_from, created_by`) — CONFIRMED. Built in Phase 6, NOT now. Rate rule CONFIRMED: a session is paid with the row whose `effective_from <=` the SESSION's scheduled start (not the approval time); the ledger credit stores `hourly_rate_snapshot_minor`.

## 2026-10-05 Applications slice status

- The current working tree contains the confirmed application fields, public submission form/API protections (same-origin, size limit, honeypot, rate limit, duplicate check, subject validation), the Phase 2 profile schema, and the un-applied profile migration.
- The Admin list is available at `/[locale]/admin/applications`; the Admin dashboard card links to it. The detail page renders contact/application data and provides localized review, rejection, approval, and one-time credential surfaces.
- Approval is intended to create the guardian/student/teacher profiles and all child accounts in one transaction. Real-Postgres integration verification remains pending because the migration has not been applied.
- The fake messaging provider is used for the current slice. Passwords are returned only in the approval response for the Admin's one-time display and are not written to logs or notification content.
- Remaining before this slice is complete: fix the failing tests, apply and verify the migration after database confirmation, verify rollback/concurrency behavior, and add the remaining Admin CRUD/profile management surfaces.

## 2026-10-03 Phase 1 audit and gap fixes

- Phase 1 audited against the repo: typecheck, lint, build, and `prisma migrate status` verified clean; tests and next-intl were missing.
- Audit deviations: init migration includes the Phase 2 `applications`/`subjects` tables; auth is next-auth v4 with username-first login; `Users` has `username` + nullable email (differs from `database-schema.md`).
- Gap fixes committed on `feature/phase-1-foundation`: branch created; previous work committed separately (docs `16b8371`, Phase 1 `118e4d6`, Phase 2 `14ec222`); `docs.zip` removed; `!.env.example` added and `.env.example` committed; three broken npm scripts deleted (`prisma migrate status`/`reset` cover them); login now redirects to the role dashboard.
- Blocked on owner: secrets rotation (seed not run), brand logo files, landing-page copy (what the academy teaches, contact info), final application form fields.

## 2026-09-30 Documentation Update

- Prompt A: corrected the schema, business model, and progress index for manual Zoom links, report-based attendance, prepaid sessions, hourly pay, append-only ledgers, and raw SQL constraints.
- Prompt B: phase-spec upgrade is next and must consume the corrected schema without editing it.

## 2026-09-30 Report Architecture Update

- Reports are one immutable historical entity linked to Session, Teacher, and Student. Rejected reports return to the teacher for correction; approved reports settle atomically and become archived.
- Settlement requires Admin or Supervisor approval, is idempotent, and rolls back both ledger effects on failure. Completed sessions may have missing reports; group sessions may include approved absent students with no financial rows.

## 2026-10-06 Documentation Sweep

- Confirmed the final report flow across context, instructions, business model, schema, and phases: teacher submission enters an approval queue; Admin or Supervisor approval is the only settlement gate.
- Documented per-student attendance reports for group sessions, explicit `STUDENT_ABSENT` outcomes, and operational interruption facts (late entry, early exit, outage, disconnection, reconnection) as review evidence rather than automatic attendance.
- Corrected the teacher payroll uniqueness rule to one `SESSION_CREDIT` per session and retained one student deduction per `(session, subscription)`. Missed/absent approved reports create no earning and no deduction.
- Clarified Supervisor permissions: may review/approve operational reports but receives no money fields and cannot perform payroll, adjustments, reversals, refunds, or payouts.
- Added Prompt C to `docs/PROMPTS.md` for future documentation consistency sweeps. No application code, Prisma schema, migrations, dependencies, or mock data were changed.

## 2026-10-06 Phase 6 Payment Gateway Review

- [MVP] Reviewed the complete payment slice currently in the working tree: provider contracts, Paymob checkout/HMAC verification, USD provider boundary, invoice checkout authorization, webhook settlement, Prisma payment models, Supervisor routing, and focused tests.
- [VERIFIED] Paymob EGP uses hosted checkout and signed webhook settlement; the browser checkout response does not mark an invoice paid.
- [VERIFIED] Settlement validates invoice ownership fields, provider, currency, amount, and pending state, then atomically creates the subscription, writes `INITIAL_PURCHASE`, marks the invoice paid, and records the payment attempt.
- [VERIFIED] Invoice settlement uses a database row lock and paid-state idempotency guard; duplicate/concurrent delivery cannot create a second subscription for the same invoice.
- [VERIFIED] USD checkout fails explicitly with `NOT_CONFIGURED`; it has no success-shaped fallback. Supervisor routes do not expose payment or payroll actions.
- [VERIFIED] `npm run typecheck`, `npm run lint`, `npx prisma validate`, `npm run build`, and Paymob tests (3/3) pass from `webapp`.
- [BLOCKED] The full Prisma schema, raw SQL migration constraints/triggers, invoice UI, report approval settlement, payroll ledger, and real-Postgres settlement integration tests are not complete. Do not mark Phase 6 complete or run migrations/seeds yet.

## Post-delivery SaaS roadmap

Documented only for now: multi-academy onboarding and billing, tenant administration, RLS and tenant switching, tenant-scoped uniqueness, provider configuration, and an optional future Zoom verification layer. No current phase creates tasks for this roadmap.

## 2026-11-30 Remember Me

- Implemented the optional unchecked-by-default login checkbox (`Remember me` / `تذكرني`), role-aware session policy and JWT/cookie/session expiry alignment. Existing account activation, `sessionVersion`, password-change revocation, deactivation and logout checks remain in place.
- Session policy: 8 hours by default; 30 days only for opted-in TEACHER/STUDENT/GUARDIAN accounts not requiring a password change; ADMIN, SUPERVISOR and unknown-role sessions remain 8 hours.
- Verification from `webapp/`: focused Jest 4 suites/22 tests passed; full Jest 14 suites/80 tests passed; `npm run typecheck`, changed-file ESLint, `npm run build` and `git diff --check` passed. Test database URL was explicitly localhost-only.
- Playwright remains pending: the configured global setup/teardown files are missing, the main config loads `.env` which points at remote Supabase, and its server command uses unavailable `sh`. No browser run or production database access occurred.
- Next priority: investigate the exact `[AUTH] LOGIN_BLOCKED` condition and confirmed device-specific cause. Free Trial/Data Integrity remain paused; no push or deployment.

## 2026-11-30 LOGIN_BLOCKED investigation

- `[AUTH] LOGIN_BLOCKED` at `webapp/lib/auth.ts` is emitted when any in-memory throttle bucket is active before database lookup/password verification; `[AUTH] USER_BLOCKED` checks the canonical username after lookup. Rules: username+IP, 3 failures/15m then 15m lockout; IP, 20/10m then 10m lockout; username across IPs, 50/60m then 15m lockout.
- Added diagnostics on both paths: generated UUID request ID, fixed bucket/reason labels, failed-attempt count and remaining lockout milliseconds. Logger receives only these safe fields. Passwords, tokens, cookies, raw IPs, full usernames/emails/phones and request bodies are not logged. Rate-limit behavior and keys were not changed.
- `getClientIp` selects the configured `TRUSTED_PROXY_HOPS` entry from the right of X-Forwarded-For (1–5; default 1), then `x-real-ip`, then `"unknown"`. Vercel docs identify XFF as the client public IP and say x-vercel-forwarded-for is equivalent; this helper does not directly read the latter. Shared egress or missing supported IP headers can make unrelated users share the IP bucket; username bucket intentionally spans IPs; process-local maps are not shared across Vercel instances.
- Tests cover all three scopes, shared and unknown IP, XFF/x-real-ip derivation, normalization, simultaneous blocks, expiration/countdown and redacted UUID diagnostics. Final verification: full Jest 15 suites/88 tests passed; focused throttle Jest 1 suite/8 tests passed; TypeScript, targeted ESLint, production build and `git diff --check` passed.
- Actual deployment headers/environment and previous active bucket remain unavailable; the mobile-specific cause is still not confirmed. Changes are local/uncommitted and await deployment approval. No production logs/data accessed, no push/deployment; do not relax limits. Free Trial remains paused.

## 2026-11-30 Authentication hotfix deployment preflight

- Owner approved production deployment of Remember Me and privacy-safe authentication diagnostics. Preflight confirmed production `main` at `43b2eb32036e6d148c51fd298df9269eea803e18`; active branch `remove_overTime_addsomeFetueres` at `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d` diverges (3 main-only / 35 active-only commits).
- Current auth implementation depends on `sessionVersion`, absent from production `main`'s Prisma schema/auth baseline. The current branch is not a safe isolated production hotfix.
- Deployment guide states pushes to `main` deploy both Vercel and Railway. No local Vercel CLI, linked `.vercel` project, or Vercel-only deployment route was found. Because the auth changes do not require Railway, no push/deployment was attempted.
- Fresh checks on the active checkout: full Jest 15 suites/88 tests, TypeScript, targeted ESLint, production build, and `git diff --check` passed. These do not validate the production-main baseline. No migrations or new environment variables are required by the auth changes.
- `.gitignore` now ignores generated screenshot, trace and temporary-test output while preserving permanent test source files; matching paths and `.env.test.local` were checked with `git check-ignore`.
- No auth commit, push, deployment, production bilingual login check, or production health check was performed. Next: establish a Vercel-only release path, port and verify against `main` without unrelated changes, then complete production checks. Free Trial and Data Integrity remain paused.

## 2026-11-30 Default Teacher Rate — verification update

- Active workspace/branch/HEAD: `G:\programming\zarabicschool`, `remove_overTime_addsomeFetueres`, `43f0cd0621ba9b65ed4a702aaeff5ebce361ab0d`; no commit or new worktree. Unrelated existing work remains untouched.
- Completed the optional custom-rate path for Admin teacher creation and pending-teacher approval. A blank custom rate uses the applicable academy default; an invalid supplied amount is rejected. Added an API regression test for no-custom creation/approval and invalid input, with verified red/green behavior for the creation case. Updated matching English/Arabic labels and guidance.
- Review follow-up fixed pending teacher earnings overcount by deduplicating group reports and excluding sessions already present in the teacher's `SESSION_CREDIT` ledger; pending-teacher approval now preserves the selected EGP/USD custom-rate currency. Regression tests also cover Admin optional-rate creation/approval, invalid supplied rates, and Supervisor rejection of rate submission.
- Fresh focused verification: 10 Jest suites / 44 tests passed. Full Jest: 25 suites / 132 tests passed. Both ran with a dummy localhost-only `DATABASE_URL` and `TEST_ALLOWED_DB_HOST=localhost`; tests use mocked Prisma and do not require or connect to a PostgreSQL service.
- Fresh checks passed: `npm run typecheck`; targeted ESLint on teacher payroll, Admin profile/API/validation, and tests; `npx prisma validate`; `npm run build`; JSON key parity for `payroll`, `adminDash`, `reportsQueue`, and `management`; and `git diff --check`.
- Code review is resolved with no remaining material issue. The reviewer noted a possible brief stale display if another approval creates a credit after the page reads the ledger; this is display-only and does not affect exactly-once settlement. No PostgreSQL migration execution, database-backed existing-row preservation, transaction rollback/retry or concurrency test, or Playwright verification was completed. No production database, migration, push, or deployment was used.
- Migration `20261130171500_default_teacher_hourly_rate` is still required before release. Admin must explicitly configure the actual academy rate, currency, and effective date after migration; only unpaid sessions may be covered by an explicitly chosen historical date. Never recalculate approved earnings.
- Free Trial and Data Integrity remain paused. Retain PostgreSQL/Playwright checks as release blockers before closing PAY-05/PAY-06 or resuming paused work.
## 2026-12-02 • Free Trial experience and Google acquisition

Planning documents are available in the [combined phase register](phase-free-trial-experience-and-acquisition.md). It links the role workflows, Google Ads, GA4, GTM and SEO specification and the local verification plan. Runtime acceptance and external activation remain pending.

The English mobile-first handoff uses seven delivery phases, starting with the shipped-code baseline and a two-child Guardian booking journey. See the [current handoff](../context/HANDOFF.md) for the observed revision and first browser gate.

Local runtime verification has started on revision 0b97d2c. See the phase register and Shared Context for the first mobile reproduction and the disposable PostgreSQL migration evidence.
