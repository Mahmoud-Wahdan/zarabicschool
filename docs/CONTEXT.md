# ZARABICSCHOOL (Madarak) — Project Context

> Purpose: stable project facts and decisions. This file is CONTEXT, not behavioral rules (those live in INSTRUCTIONS.md).
> Owner: Mahmoud Wahdan. Client: Zarabicschool Academy (owned/managed by a woman referred to as "the ZarabicSchool owner" — get her exact name/title before writing it into user-facing docs).
> Adopted source-of-truth scope document: the official "ZarabicSchool" project overview (24 sections, Arabic) — supersedes earlier informal notes where they conflict.
> Last revised: 2026-10-18 — **9th revision (Session 1: reports, report languages, role dashboards)**: report visibility/delivery is now on SUBMIT (guardian + student per visibility rules), not on approval — approval concerns teacher pay only; the **monthly report** is a NEW, separate report stream (resolves the old "same stream, confirm in Phase 7" line); **report languages** (ar/en/fr/de/tr on the student, per-report `language`); a rejection counter (PROPOSAL) replaces any automatic red mark on rejections — the red mark stays for LATE reports only; a student WITH a guardian has NO finance access at all (server-enforced); the Stitch design folder is the UI/UX reference; the fake messaging provider is removed. Earlier — 2026-10-07 — **8th revision, RECONCILED**: the 7th-revision decisions remain in force, with provider-managed renewals, fixed subscriber pricing, mandatory student evaluation details, and the Zoom overlap warning now confirmed. Earlier — **7th revision**: decisions from the owner's MCQ rounds — Admin/Supervisor APPROVAL of the report triggers pay; Supervisor = Admin without money and without managing admins; Paymob (EGP) + a USD gateway; monthly 8-session plan with no rollover + pay-per-session credits; monthly payout; DB-polling scheduler; no mock data (schema first, full seed, UI on real data). Earlier — **6th revision**: payment gateway + automatic recurring billing in USD (Section 20), Supervisor role (Section 4), OpenWA credential delivery starts now (Section 5), dashboards UI/UX plan (Section 21), documented conflict on who approves reports (Section 7). Earlier — **5th revision (2026-09-29)**: NO Zoom API (Admin creates meetings in Zoom and pastes the link), teacher pay is triggered by the teacher's REPORT, no recordings, no embedded Zoom, prepaid session packages, hourly teacher pay, staged delivery; plus per-student reports, report visibility, no trial sessions, and the post-delivery SaaS roadmap (Section 19). The 5th-revision submission-triggered pay wording is obsolete.
>
> **Labels:** CONFIRMED (owner decided) / PROPOSAL (suggested, not yet accepted) / OPEN (undecided, do not invent) / ASSUMPTION (must be verified).
> Section numbers are stable — INSTRUCTIONS.md references them. Do not renumber.
> **Historical work mode (2026-10-18; superseded):** the old instruction to implement first and test only after authorization is no longer current. The owner has authorized test-first Free Trial implementation and safe local verification; use the current repository and Shared Context instructions.
>
> **Scope and policy addendum (2026-11-30; updated 2026-12-01):** the owner approved the free-trial lesson workflow and its eligibility, request, scheduling, attendance, credit/payroll, cancellation, conversion and account-provisioning rules. The 2026-12-01 directive explicitly includes existing eligible Students as well as newly registered Students; registration date is not an exclusion. A Student with no paid lessons/enrollment or previous trial may request; zero remaining credits alone is not eligibility. This supersedes historical D15 and the earlier no-backfill default. Detailed rules are in `docs/context/BUSINESS_RULES.md`; technical decisions are in the Free Trial spec/plan.

---

## 1. Business Context — why build vs. subscribe

A live, mature competitor product exists: **madarakeg.com** ("مدارك"), a working SaaS with real paying customers, starting at 500 EGP/month, doing a very similar job (scheduling across timezones, multi-currency collection, virtual classroom, auto payroll, WhatsApp integration, child safety).

**Decision (confirmed):** build anyway, not subscribe. Reasons stated by the owner/Lens Media:
1. Lens Media already runs full services for Zarabicschool (marketing, editing, content) — building the system is a natural extension, and "we're better positioned to earn this money" than paying a competitor.
2. Intent to eventually turn this into a full SaaS product sold to other academies — Alaa and Zarabicschool's owner both know madarakeg.com exists and explicitly want to build their own instead.
3. The Zarabicschool owner tried madarakeg.com and rejected it: too complex, its live-session tooling weaker than a plain Zoom call, and — critically — **its payroll pays teachers even when they don't show up to a session**, which she wants fixed here. *(See Section 6, "Trust model": with manual Zoom links this is addressed by report-gated pay + Admin review, not by automatic verification.)*

**Consequence:** because the long-term intent is a resellable SaaS, security/data-integrity discipline (Section 7 of INSTRUCTIONS.md) applies with *more* weight than a purely internal tool would.

---

## 2. Domain & Source Material

- **Primary source of truth for scope:** the official ZarabicSchool project document (24 sections).
- Brand guide PDF (Zarabicschool logo system v1.0) — see Section 3.
- `docs/specs/*` were generated with Gemini (Antigravity) from the owner's answers and are being revised to match this file.
- **UI reference:** four screenshots of a similar product's teacher app (owner, 2026-09-29) — see Section 6, "Teacher experience". They are a UX reference only; do not copy branding.
- **UI/UX design reference (owner, 2026-10-18): the Stitch export** — `docs/stitch_zarabicschool_edtech_management_platform/`: 31 screen folders (screenshot + `code.html` each; `zarabicschool_11` has a screenshot only) plus `academic_precision/DESIGN.md`, the "Academic Precision" design system (colors, typography, spacing, radius, elevation, component specs — read it fully before touching any screen). Design reference ONLY: extract tokens and implement them with the existing Tailwind/Next.js components and the shared app shell; do not paste the CDN-based HTML or build parallel components. Screen→role map and the conflict rules live in Section 21.6. Where the Stitch screens conflict with confirmed decisions, the confirmed decisions win.

---

## 3. Brand / Design Reference

- **Name:** Zarabicschool — "تعلّم العربية والقرآن ... بنيَة تضيء قلبك" / "Learn Arabic & Quran... with a foundation that lights your heart"
- **Colors:** Navy Blue `#1B365D` (primary), Emerald Green `#00897B` (secondary/CTA), Warm Gold `#D4AF37` (accent). Suggested mix: 60% neutral, 30% Navy/Emerald, 10% Gold.
- **Typography:** Arabic — Cairo (headings) / Tajawal (body). English — Montserrat.
- **Logo:** Arabic letters ز (Z) and ع (A) inside a mihrab/dome-shaped frame. Use the files from the brand PDF; do not recreate them.

---

## 4. Users & Roles — CONFIRMED

1. **Student** — own data, schedule, upcoming/past sessions, Zoom link per session, attendance history, homework (CONFIRMED 2026-10-18: a student WITH a guardian sees the homework, notes and attachments of the teacher's session report; an adult student without a guardian sees the whole report; monthly-report student visibility = Section 9), announcements. A student WITH a guardian has NO finance access at all (Section 12/§21.6).
2. **Guardian** — centralized view across all linked children: schedules, attendance, financial status (remaining sessions), teacher-written progress reports, updates. Can also apply through the guardian application form.
3. **Teacher** — own schedule, assigned students, a button beside each student's session that opens Zoom, a report form per session/student, and a dashboard with her sessions and her salary (Section 6, "Teacher experience").
4. **Admin (SuperAdmin)** — full control, including all money: applications, all accounts, subjects/relationships, schedules and **Zoom links**, reports review, outage requests, replacement sessions, finances, payroll adjustments and payouts, announcements. Admin provisions all accounts. A student sees the **homework, notes and attachments** of the teacher's reports (an adult student without a guardian sees the whole report); see Section 9.
5. **Supervisor (مشرف)** — role CONFIRMED (owner, 2026-10-06): **can do everything the Admin can, except financial controls, privileged-account creation and management of Admin accounts.** Concretely: applications (review/approve → account creation), accounts and profiles, subjects/relationships, schedules and Zoom links, approving/rejecting teacher reports, outage requests, replacement sessions, complaints, announcements, and audited scheduling overrides. NOT allowed: invoices/payments/gateway/plans/prices/exchange rate, payroll, adjustments, overtime approval, reversals, disbursements, refunds, creating Admin or Supervisor accounts, editing or deactivating Admins, system settings. Note: approving a report is what releases the teacher's pay, but the system writes the ledger and the Supervisor never sees or edits amounts. Enforcement is **server-side** through one permission map. Schema: `UserRole` gains `SUPERVISOR`; PROPOSAL: rename `ADMIN` → `SUPER_ADMIN` while migrations are disposable.

**Relationship rules (CONFIRMED):**
- One guardian → many students. One student → exactly one guardian.
- Teachers ↔ Subjects: many-to-many. Students/Admin may propose pairings; **Admin confirms**.
- **Three application forms** (guardian, student, teacher), each with its own fields (exact fields = OPEN). A student application must identify the guardian (name, phone, relationship) so Admin can link an existing guardian or create one first (PROPOSAL).

---

## 5. Onboarding, Authentication & Security — CONFIRMED (one open sub-question)

**Landing page → application form (guardian / student / teacher) → Admin receives → Admin validates (REVIEWED) → Admin accepts (APPROVED) → each accepted user receives their own username + temporary password → first login → `must_change_password` forces a new password → role-based dashboard.**

- **Login identifier: `username`** — CONFIRMED (owner, 2026-10-07); email optional.
- No public self-registration. WhatsApp is notifications only, never authentication.
- **Auth = NextAuth/Auth.js only** (credentials, bcrypt). No `JWT_SECRET`.
- `must_change_password` enforced **server-side**, not only by redirect.
- **No self-service password reset in MVP.** An Admin or authorized Supervisor can reset another account’s password from the shared directory. The next sign-in requires a password change.
- **Shared user settings.** Admins can edit every role in their academy. Supervisors can edit non-Admin accounts, including other Supervisors. Role is read-only and announcement opt-out is Admin-only. Managers use their personal settings to change their own password. Password changes, resets, explicit revocation and deactivation invalidate earlier sessions. Reactivating an account requires a fresh sign-in.
- **Login rate limiting** from Phase 1 (in-memory locally; a shared store later).
- `NotificationLog` never stores password values.

**Credential delivery:** primary WhatsApp via OpenWA — CONFIRMED. **The fake messaging provider is REMOVED (owner, 2026-10-18):** `OpenWAProvider` is the only production provider behind `MessagingProvider`, selected by configuration; no fake providers are allowed in production code (INSTRUCTIONS.md §10). If the `OPENWA_*` environment variables are missing, nothing crashes and nothing rolls back: the send fails with a redacted `NotificationJob` row (status FAILED; the `notification_jobs` table doubles as the NotificationLog — no separate table exists). A failed send must not roll back the approval; the password goes only into the outgoing message and never into logs or the job row; the Admin one-time credentials panel stays as the fallback. **SMS is post-MVP and may never be built** (CONFIRMED). PROPOSAL for the MVP fallback: Admin sees the temporary password once in the admin UI and delivers it manually.

---

## 6. Live Sessions — Zoom via manual links (owner, 2026-09-29 — CONFIRMED)

### The model
- **No Zoom API of any kind.** No Server-to-Server OAuth, no WebSocket events, no meeting registration, no REST reports, no reconciliation. **No embedded Zoom interface** and **no recordings / replay** (unlike madarakeg.com).
- **Admin creates the meetings/sessions inside Zoom itself** (Zoom app or web) and **adds the Zoom link to the session in the platform**. Recurring weekly patterns: PROPOSAL — the same link is copied to every generated session, editable per session.
- Teacher and students see the session in their dashboard with a **button beside the student's name/session that opens Zoom directly**; when they finish they come back to the platform.
- Same button works on desktop and mobile.
- ASSUMPTIONS to sort out in practice (not code): how the teacher starts a meeting Admin created (alternative host / host link — the platform stores one join link, plus an optional host link if needed); how many simultaneous meetings the academy's Zoom account allows. The Zoom plan/cost conversation with Alaa is still pending.

### Consequence: attendance is no longer machine-verified
The platform cannot know who actually joined. **"The session happened and the student attended" = what the teacher states in her report.** This replaces the earlier Zoom-event design (WebSocket consumer, event keys, attendance segments, reconciliation) — all removed from the MVP.

### Trust model — safeguards (PROPOSAL, owner to confirm)
Pay depends on the teacher's word, so the design adds cheap controls instead of Zoom verification:
1. A report can be submitted only by the assigned teacher, only for a session in her schedule, only **after the scheduled end time** (server-side check), and only once per (session, student).
2. Money is written only inside the report-**approval** transaction (Section 7); fields that affect money cannot be edited after submission.
3. Admin/Supervisor approval queue: nothing is paid until a report is approved; anything wrong afterwards is reversed with adjustment/refund ledger entries (never by editing history).
4. Students/guardians see attendance per session on their dashboards (natural cross-check). A "dispute" button is a Post-MVP candidate.
5. The Zoom button goes through a small platform redirect that logs "user X opened the link for session Y at time T" — soft evidence for Admin, not proof (PROPOSAL, tiny).
6. Later option (Post-MVP, only if the client wants proof): add a Zoom API verification layer on top; the ledger design does not change.

### Teacher experience (from the reference screenshots)
- **Dashboard:** total sessions/hours assigned, done, remaining, attended percentage, and **her salary so far, rising with each APPROVED report (pending-approval amount shown separately — PROPOSAL)**; fines/bonus appear as adjustments; an "estimated month salary" widget is optional (owner to say which widgets he wants).
- **Today's classes:** list of student rows (student name, date/time, subject, duration, status such as Attended / Waiting / Pending); a "View" action; the Zoom button beside the student.
- **Report icon** appears **only after the session ends** (PROPOSAL: once the scheduled end time has passed). It opens the **"End class" form**: Class Remark (required dropdown), Summary (required), Homework (required), Notes, Upload files (image / PDF / other). Options of the dropdown = OPEN.
- Mobile-first layout.

### Session model — CONFIRMED
- **Phase 3 decisions (owner, 2026-10-06):** Admin (SuperAdmin) and Supervisor create, edit, cancel and replace sessions; the **Teacher can only request** a change (no direct mutation). The student's credit is **reserved when the session is scheduled**; insufficient credit blocks creation (audited Admin/Supervisor override only). **Recurring = a weekly series** (weekday + local time + timezone + duration + teacher + subject + students + Zoom link + start date + total weeks; the link is copied to each generated session and editable per session). The system generates sessions **only up to the available credit** (each session reserves a credit from a subscription period that covers its date); the remaining weeks stay pending. **When credit arrives (e.g. an automatic renewal is paid) the worker continues the series from where it stopped.** Group series (PROPOSAL): a week is generated only if every student has credit; otherwise the series pauses and Admin is told. If a renewal fails nothing new is generated; sessions already scheduled and teacher pay are unaffected. (Owner, 2026-10-07.) The platform stores a **join link and an optional separate host link**; students and guardians see the join link only; the host link is visible to Admin, Supervisor and the session's teacher. Times are stored in UTC and shown in the viewer's IANA timezone.
- Private (1:1) and group (1:N), configured by Admin. Weekly recurring patterns instead of creating every session by hand.
- **Absences / outages / replacement sessions:** if a session does not take place, the teacher reports it (student absent, etc.) and no money moves. **Student or teacher can submit an outage/absence request through an in-app form (MVP)** → Admin queue. Admin coordinates the reason with the student side and the teacher as a human matter; the system does not relay it. Admin schedules a **replacement session** linked to the original (`replacement_for_session_id`).
- Removed with the Zoom events: the 25%-of-duration absence timer, late-join detection, "teacher joined / student joined" alerts. (The teacher marks the outcome in the report.)

### Notification chain (WhatsApp via OpenWA)
1. Session created → teacher notified.
2. About 2 hours before → WhatsApp reminder to the **teacher, the student and the guardian** (CONFIRMED). **At the scheduled start → a second WhatsApp message with the Zoom join link** (CONFIRMED, owner, 2026-10-06; recipients as in the reminder). Links are never logged; a failed send is recorded and never rolls back the session.
3. Scheduled end passed → teacher asked to write the report (mandatory; its approval by Admin/Supervisor triggers her pay); student asked to write an evaluation (**optional**).
3b. **Report SUBMITTED → the guardian (and the student, per the visibility rules in Section 9) is notified immediately (WhatsApp via `MessagingProvider`) in the report's language (Section 9) — owner decision 2026-10-18.** Admin/Supervisor review has NO effect on visibility or delivery: the report is visible to the guardian/student the moment it is submitted, in every status. Approval concerns teacher pay only. If a report is rejected and corrected it stays the same row: viewers see the latest content, and no second WhatsApp is sent for the same report (PROPOSAL).
4. Report still missing ~15 minutes later → second notification.
5. Still missing after that → **red mark** on the teacher, visible to Admin — for a late **report** only. PROPOSAL: T+0 notify, T+15 reminder, T+30 red mark. Timing measured from the scheduled end.
6. Optional low-balance warning when ~75% of the package is used (Post-MVP candidate).

---

## 7. Financial Model — teacher pay & student credits (HIGH RISK — treat like a payment system)

### The core rule — CONFIRMED (7th revision, 2026-10-06)
Two units, on purpose:
- **Student = prepaid session credits** (counted in sessions). Student money lives on Invoices (Sections 12 and 20).
- **Teacher = money by the hour**, independent of what the student paid. The hourly rate is agreed between the academy and each teacher and entered by Admin.

**Money moves only after Admin or Supervisor APPROVES the teacher's per-student report. Submitting the report moves nothing.** (Supersedes the 5th-revision "submission triggers pay". This matches PROGRESS.md and the phase-05/06 specs.)

**Session completion (owner, 2026-10-25 — CONFIRMED):** a session stays `SCHEDULED` until the teacher has SUBMITTED a report for EVERY roster student (each student's report is independent); at that moment it becomes `COMPLETED`, in the same transaction as the last report. A later rejection never reverts it. Completion moves no money — settlement stays driven only by approval of each report.

**Report lifecycle:** `SUBMITTED → APPROVED → ARCHIVED` (archival happens in the settlement transaction), or `SUBMITTED → REJECTED → SUBMITTED` after the teacher corrects. The same `Reports` row is edited before archive; there is no revision/version table. Reports are per student, also in group sessions.

**Rejection counter (PROPOSAL, 2026-10-18 — instead of any automatic red mark):** reports carry a `rejection_count`, incremented on each Admin/Supervisor rejection; Admin/Supervisor see it on the report and in a per-teacher summary. There is NO automatic red mark and NO automatic penalty from rejections; the red mark stays for LATE reports only (Section 6). The system records, the Admin decides (INSTRUCTIONS.md §6).

**Approval transaction — ONE database transaction, when the report says the student ATTENDED:**
1. one `SESSION_DEDUCTION` (−1 session) on that student's credits;
2. one `SESSION_CREDIT` to the teacher = **scheduled duration × her hourly rate**, created once per session by the first approved attended report (rate = the `TeacherRates` row whose `effective_from` ≤ the session's scheduled start; the credit stores the minutes and a rate snapshot);
3. attendance is written to `SessionStudents`, and `Reports.settled_at` + `archived_at` are set.
If the report says the student did not attend, that student's attendance becomes `STUDENT_ABSENT` and neither that student nor the teacher receives a financial entry. The session itself is marked `MISSED` only when the session did not take place; a group session can therefore be completed while some students are absent.

**Who may do what with money:**
- **Admin and Supervisor** may approve/reject reports. The system itself writes the ledger rows. A Supervisor never sees or edits amounts (server-enforced, not only hidden in the UI).
- **Admin only** (PROPOSAL, consistent with "Supervisor has no money access"): overtime approval, payroll adjustments, reversals of a wrongly settled report, monthly payroll close and disbursements, refunds, exchange rate, plan prices.

### Student credits — CONFIRMED (2026-10-06)
- **Monthly plans:** Admin defines plans; the base plan is **8 sessions per month**, and other tiers can exist. Charged automatically every month (Section 20). Each period grants N sessions; **unused sessions do NOT roll over** — they expire at the end of the period. **Annual subscriptions also exist** (owner, 2026-10-07): same tiers; **sessions are granted monthly with no rollover while the payment is made once a year**. Pay-per-session: the payer picks any number up to the Admin-set maximum (example: 16).
- **"على كيفك" (pay per session):** the payer chooses any number of sessions and pays the per-session price × count. These credits **never expire**. (Min/max count: OPEN.)
- Credits work for any subject and any teacher.
- **Consumption order** (PROPOSAL): earliest-expiring credits first; pay-per-session credits last.
- **Prices:** Admin sets prices in ONE currency; the system converts to the other using an exchange rate set by Admin. Every invoice stores the rate used (snapshot). Changing the rate affects new subscriptions only; existing subscribers keep the price agreed at subscription creation.
- **Scheduling:** blocked when the student's remaining sessions run out (scheduled-but-unsettled sessions count against the balance). Admin **or Supervisor** may override; the override is audited with a reason.
- **Reservation lifecycle (PROPOSAL — verify against the Phase 3 implementation):** scheduling creates a per-(session, student) reservation; the reservation is released on cancellation or an approved absence; on approval of an attended report it is consumed by the `SESSION_DEDUCTION` in the same settlement transaction. Reservations are not ledger entries; balance available = ledger sum − active reservations.
- If a balance still goes negative at settlement, settle anyway and flag Admin. **The teacher's pay is never blocked or reduced by the student's package or payment state.**
- Failed renewal: grace period, then only NEW scheduling is blocked (Section 20.6).

### Teacher pay details — CONFIRMED
- Pay basis = the scheduled duration, **proportional by the minute: `scheduled_minutes × hourly_rate ÷ 60`**, rounded half-up to the minor unit (rounding = PROPOSAL). **Overtime:** the teacher says so in her report; Admin decides; approved extra minutes are paid at the same per-minute rate as an `ADMIN_ADJUSTMENT`, never by re-settling. (Owner, 2026-10-07.)
- **Payout cycle = monthly:** at month end Admin closes the payroll and records the payment (`DISBURSEMENT`) per currency.
- Teacher balances are kept per currency (ISO `USD`, `EGP`); **no automatic conversion** — Admin converts manually.
- Rate storage = effective-dated `TeacherRates` table (`id, teacher_id, hourly_rate_minor, currency, effective_from, created_by`), built in Phase 6.

### Double-payment protection — CONFIRMED design (built in Phase 6)
1. One transaction: ledger rows + report markers commit or roll back together.
2. **One report per (session, student)** — unique constraint.
3. Unique constraints on the ledgers: one `SESSION_CREDIT` per session; one `SESSION_DEDUCTION` per (session, subscription). A duplicate insert (or a second approval click/retry) = "already settled", not an error.
4. Money-affecting fields (attendance outcome, claimed extra time) are frozen once the report is submitted; after approval the row is archived and immutable.
5. Server-side checks: assigned teacher, after scheduled end, session not cancelled, approver is Admin/Supervisor.
6. Corrections only by `ADMIN_ADJUSTMENT` / `REFUND` / reversal entries — never by editing or deleting history.

### Dual ledger — CONFIRMED
- **`SubscriptionLedger`** (student, counted in sessions): append-only; `INITIAL_PURCHASE` (+N on every confirmed paid invoice, including renewals), `SESSION_DEDUCTION` (−1), `EXPIRY` (NEW — written by the worker at period end for unused monthly sessions), `ADMIN_ADJUSTMENT`, `REFUND`. Balance = sum of `sessions_delta`; no mutable counters. Monthly grants carry an expiry date (PROPOSAL).
- **`PayrollLedger`** (teacher, money per currency): append-only, never UPDATE/DELETE; `created_by = NULL` for system entries, NOT NULL for Admin; `SESSION_CREDIT`, `ADMIN_ADJUSTMENT` (fines, bonus, overtime), `DISBURSEMENT`. Each credit stores the report that triggered it, the minutes credited and the hourly-rate snapshot.

### OPEN sub-decisions (do not invent — ask when implementation reaches them)
1. ~~Rounding~~ — pay is proportional by the minute (owner); only the final rounding to the minor unit is a PROPOSAL (half-up).
2. "على كيفك": **max sessions per purchase = 16** (Admin-configurable; owner's example); the minimum was not stated (ASSUMPTION: 1). **Settings key (owner, 2026-10-25):** the authoritative AcademySettings keys are `billing.pay_per_session.min` / `billing.pay_per_session.max` (the keys the running code reads, `webapp/lib/billing/pay-per-session.ts`); the seed's `pay_per_session_min/max` are unread and are removed from the seed (Session 5 plan A0).
3. Number of grace days (owner said "e.g. 3" — default 3, configurable). Still to confirm.
4. Report availability — CONFIRMED (owner, 2026-10-07): the report is per session/student and becomes available after the session ends (the scheduled end).
5. Late-report timing — T+0 notify, T+15 reminder, T+30 red mark from the scheduled end: accepted by the owner (2026-10-07).
6. Whether the teacher sees "pending approval" earnings separately from approved ones (PROPOSAL: yes) — owner said "ok", treated as accepted.
7. **Student evaluation is MANDATORY** (owner, 2026-10-07): **the student fills it** (an adult or a minor; a guardian may add an optional one). Fields: opinion of the teacher and of the session in general, whether they benefited (yes/no), a teacher rating, a quality rating, and suggestions/problems. If it is not submitted: reminders + a flag visible to Admin; it **never blocks sessions and never affects teacher pay** (owner). Visible to Admin only.
8. How a wrongly settled report is reversed — PROPOSAL accepted (one Admin action writing the reversing entries).
9. **Phase 6 decisions CONFIRMED (owner, 2026-10-14):** rounding half-up to the minor unit with `INTEGER` entries (revisit BIGINT at SaaS time); reversal = one Admin-only action (reversing ledger entries, reason mandatory, report stays ARCHIVED; in a group session the teacher credit is reversed only if no other attended report remains); zero-session mechanism = the Phase 3 reservation + block + audited override, Phase 6 adds the `CONSUMED` conversion and the negative-balance flag; one currency per teacher, pay is by the HOUR (not per group or per student); "على كيفك" min 1 / max 16; grace period 3 days. USD gateway: Dodo vs Xpay still being evaluated (Xpay's USD acceptance/settlement could not be verified from public pages); OpenWA number switch happens before real data/launch.

*Historical resolved list (2026-10):* prepaid credits; hourly pay independent of price; approval (Admin/Supervisor) triggers the pay; reports per student also in groups, the teacher's credit once per session; overtime decided by Admin; outage/absence form in the MVP; red mark for late reports only; ~~no trial-session type~~ (superseded by the 2026-11-30/2026-12-01 Free Trial authorization); no Zoom API / recordings / embedded interface; monthly payout; scheduling blocked at zero with audited override; class-remark list; attachments rule (Section 9).

---

## 8. WhatsApp — role clarified

WhatsApp is used **only** for: credential delivery, registration/status updates, payment info (receipts, renewal reminders, failed-renewal notices), session reminders (teacher + student + guardian), report notices (**the guardian — and the student, per the visibility rules — is messaged automatically when the teacher SUBMITS a report, NOT on approval — owner decision 2026-10-18, superseding the old "on approval" confirmation**; the notice uses the report's language when a template exists, else the recipient's locale), monthly-report reminders (PROPOSAL, Section 9), payroll-related alerts. It is not authentication and not a source of truth.

**Provider: CONFIRMED — OpenWA** (self-hosted, unofficial, whatsapp-web.js based), because the official Cloud API could not be obtained.
- Auth: `X-API-Key` header; sending number linked via a QR-scanned session.
- Currently running locally without Docker; session connected.
- Behind a `MessagingProvider` interface.
- **Risk:** unofficial → number can be banned. Dedicated number; never the only channel for critical flows.

---

## 9. Reports & Evaluations — CONFIRMED MVP feature (rewritten 2026-10-18)

**Two separate things, never mixed:**
- **A) DELIVERY / VISIBILITY — automatic, independent of Admin review:** the teacher submits → the report is **immediately visible** (dashboard + WhatsApp via `MessagingProvider`) to the guardian and the student per the visibility rules below. Admin/Supervisor approval/rejection has NO effect on visibility. If a report is rejected and corrected it is the same row: viewers see the latest content, and no second WhatsApp is sent for the same report (PROPOSAL).
- **B) PAY — SESSION report only:** Admin/Supervisor approval of the session report triggers the existing atomic settlement (Section 7, unchanged). Rejection returns the report to the teacher (existing flow).

**Report streams (two, separate):**
1. **Teacher session report** ("End class"; mandatory; its approval by Admin/Supervisor triggers her pay): class remark, summary, homework, notes, optional attachments (Section 6). Written **per student**, also in group sessions. Fields: class remark (Admin-managed list in AcademySettings), summary (required), homework (required), notes, attachments (JPEG/PNG/WebP/PDF + audio MP3/M4A/OGG/WAV by signature check, max 10 MB each, private Cloudinary "authenticated" assets — switched from Supabase Storage on 2026-10-25). Submitting is possible only after the scheduled end, only by the assigned teacher, only once per (session, student).
2. **Teacher monthly report (NEW, added 2026-10-18 — resolves the old "may be the same stream, confirm in Phase 7" line):** a **separate report stream**, same permission model as the session report (only the assigned teacher, per student). **NO money, NO attendance, NO ledger, NO approval gate** — it is pure communication to the family. Fields: month (default = previous month); achievement over the month (long text, required); learning progress (Excellent / Very Good / Good / Very Slow Progress); active and focused in class (Always / Often / Sometimes / Rarely); completes homework/tasks (Always / Most of the time / Sometimes / Rarely); comes on time (Always / Often / Sometimes / Rarely); sessions rescheduled in the month (None / 1 / 2 / More than 2 — **computed automatically** from replacement sessions / approved outage requests; pre-filled, read-only); areas needing additional support (text); key learning objectives for next month (text). Rules (PROPOSAL until the owner confirms): unique per (teacher, student, month); only for a month that has started; the teacher may edit for 7 days after submission, then it locks; the DB-polling worker sends the teacher a reminder on the 1st and 3rd of the month for missing reports.

**Report languages (client requirement, 2026-10-18):** teachers write in the student's language — `ar / en / fr / de / tr`.
- `report_language` on the student (default `ar`), editable by Admin/Supervisor (student profile + application mapping). There is no "fusha" field.
- Separate from the site UI locale: the site stays `ar`/`en`; fr/de/tr as UI languages are OUT of scope.
- The report form (labels, dropdown options, placeholders, validation messages) renders in the report language. The teacher can change a given report's language via a selector (default = the student's `report_language`); each report row stores its `language`.
- No machine translation: the teacher writes the free text in that language. Reports are shown in the language they were written, with the correct direction (rtl for ar, ltr otherwise), regardless of the viewer's UI locale; the surrounding chrome stays in the UI locale.
- Class-remark options: an Admin-managed list in AcademySettings, each with a label per language (ar/en/fr/de/tr). Seed: Excellent, Very Good, Good, Acceptable, Needs Improvement, with translations.
- WhatsApp report notices use the report's language when a template exists, else the recipient's locale. No hardcoded strings.

**Visibility rules (same for session and monthly reports; CONFIRMED 2026-10-18):**
- Guardian, Admin, Supervisor: the whole report (Supervisor never receives money fields — there are none in reports, but this holds everywhere).
- Student WITH a guardian: session report → homework, notes, attachments only; monthly report → only "key learning objectives for next month" (PROPOSAL).
- Adult student WITHOUT a guardian: the whole report.
- Teachers never see other teachers' reports.
- Evaluations (student/guardian → about the teacher) stay **Admin-only** (CONFIRMED).

**Admin as decision-maker (owner, 2026-10-18):** an Admin/Supervisor **session-detail page** shows, side by side and READ-ONLY: the teacher's report, the student's evaluation, the guardian's evaluation (if any — evaluations arrive in Phase 7; the page reserves the panel), recorded attendance, and settlement history (money panels are Admin-only; a Supervisor receives no money fields). **THE SYSTEM RECORDS, THE ADMIN DECIDES:** the system never compares reports against evaluations, never detects conflicts, never flags disagreements, never decides who is right. Corrections happen only through the existing Admin-only reversal / `ADMIN_ADJUSTMENT` actions (reason mandatory, history never edited).

**Other report-related rules kept from earlier revisions:** the student/guardian evaluation of a teacher is visible to Admin only (CONFIRMED); the post-session evaluation form is mandatory (owner, 2026-10-07) and never blocks sessions or pay; teacher lateness with the report is tracked (notifications + red mark — late reports only).

---

## 10. Technology Stack

- **Frontend:** Next.js (App Router), Tailwind CSS, TypeScript, `next-intl` (Arabic primary + English, RTL first-class).
- **Backend/API:** Next.js route handlers / server actions.
- **Background work:** timed notifications (2h reminder, report reminders, red mark) and the OpenWA sender need something running continuously. OpenWA itself is a self-hosted service that must stay up. **CONFIRMED (2026-10-06): a simple database-polling worker** (checks a jobs table every minute; no Redis/BullMQ in the MVP). It runs reminders, report notices, red marks, monthly-credit expiry and monthly credit grants for annual plans. Subscription charging and renewal retries are handled by the payment provider; our webhook is the source of truth.
- **Database/ORM:** PostgreSQL + Prisma on **Supabase** (transaction-mode pooler `DATABASE_URL` + `DIRECT_URL` for migrations) — CONFIRMED. Partial unique indexes, CHECK constraints and triggers are raw SQL inside Prisma migrations.
- **File storage (owner, 2026-10-25):** private **Cloudinary** "authenticated" assets (report attachments + payment proofs) behind `StorageProvider`; signed uploads from our server only (no unsigned preset, secret server-only); the DB stores the object identity (`file_path` = public_id, `storage_provider`, `resource_type`, `format`, `size_bytes`), never a URL; downloads = short-lived signed Download-API URLs issued only after the app's authorization check. Rows written before the switch stay in Supabase Storage (legacy read path; nothing migrated or deleted without the owner).
- **Video:** Zoom used from outside the platform via links (Section 6). No Zoom SDK, no Zoom API client.
- **Messaging:** OpenWA behind `MessagingProvider`. SMS: post-MVP, may never be built.
- **Payments (NEW):** hosted-checkout gateways behind a `PaymentProvider` interface: **Paymob (EGP)** + a USD gateway (provider OPEN, Section 20.3). No card data on our servers.
- **Validation:** Zod. **Testing:** Jest + Supertest, React Testing Library, Playwright.
- **Hosting:** decided at deployment time (owner, 2026-09-29). Working assumption: a small VPS for the web app and the always-on pieces.

---

## 11. Tenancy & Scope — DECIDED

- **Single-tenant for Zarabicschool only.** No multi-tenant middleware, no RLS now.
- Keep an `academy_id` column (single seeded academy row, not an env var) on tenant-owned tables for a later SaaS conversion. Schema convention, not a security boundary in v1.
- *Future note:* if RLS is added later, set tenant context with `SET LOCAL` inside a transaction (transaction-mode pooling).
- **Explicitly out of MVP:** multi-institution support, complex SaaS administration. (Payment gateway moved INTO scope by the owner on 2026-10-06 — Section 20.) (The post-delivery SaaS plan is in Section 19.)

---

## 12. Payment Model (student-facing) — DECIDED (7th revision)

Online payment through payment gateways, with automatic monthly renewal (full design in Section 20).
- **Finance wall (owner, 2026-10-18): a student WITH a guardian has NO finance access at all** — no invoices, no prices, no pay actions, no proof uploads, no finance nav item; only the remaining-sessions count may be shown. Enforced SERVER-SIDE in the API/data layer: a direct URL/API call as this student must return 403/404. **An adult student without a guardian pays for himself** and sees invoices/finance.
- The payer (the guardian, or an adult student without a guardian) **chooses the currency at checkout: EGP → Paymob; USD → a second gateway** (provider OPEN, Section 20.3).
- The money reaches the academy in the currency that was paid (owner's requirement; whether each provider really settles that way must be verified — Section 20.3).
- Flow: Invoice `PENDING` → hosted checkout → provider webhook (signature verified) → Invoice `PAID` → `SubscriptionLedger` `INITIAL_PURCHASE` (+N sessions). Money is integer minor units + ISO currency everywhere.
- **Manual proof upload (receipt image/transaction reference → Admin confirms)** was the old flow. PROPOSAL: keep it only as a fallback that reuses the same Invoice states; it is not a priority.
- **The academy bears all costs** (gateway fees, refunds, chargebacks) — the price shown to the payer has no fee added.

---

## 13. Implementation Phases

**Rule (owner, 2026-10-06): no mock data anywhere in the project.** First the FULL database schema for all phases, then a seed that covers everything, then every screen is built and tested against the real seeded database.

0. **Full database (NEW, first)** — all tables/enums of every phase in Prisma, raw-SQL invariants (partial unique indexes, CHECKs, append-only triggers, `ON DELETE RESTRICT`), a production-safe base seed (academy + admin) and a complete demo seed (all roles, plans, invoices, sessions, reports, ledgers, flags, requests, announcements), plus `db:verify`. Must include the new tables of Section 20 and the `SUPERVISOR` role.
1. **Foundation** — platform structure, login, accounts, permissions (Admin/Supervisor/Teacher/Student/Guardian), basic dashboards. OpenWA credential delivery (Section 5) belongs here.
2. **Educational management** — students, guardians, teachers, subjects, relationships, the three applications and their approval/provisioning, Admin CRUD.
3. **Schedules & sessions** — schedule creation, recurring patterns, Zoom link per session, replacement sessions, session log, scheduling block at zero credits with audited override.
4. **Live sessions via Zoom links** — the Zoom button (with the small logging redirect), link management, teacher/student session lists. A small phase.
5. **Session reports & attendance** (the spec file name still says "recordings"; there is no recordings feature) — report form with attachments, **Admin/Supervisor approval queue**, attendance from approved reports, notifications and red mark, outage/absence requests, overtime claims. **Added 2026-10-18: the monthly report (Section 9) belongs to this phase's reports stream, plus report languages and the submit-time visibility/delivery change.**
6. **Financial management** — plans, invoices, ledgers, **approval-triggered hourly settlement (Section 7)**, monthly payroll close and disbursements, exchange rate.
   - **6b. Online payments & automatic renewal (Section 20)** — Paymob (EGP) + USD gateway behind `PaymentProvider`, provider-managed subscriptions, webhooks, and failed-renewal grace.
7. **Admin & reports** — admin/supervisor dashboards, review queues, evaluations, announcements, complaints.
8. **Testing & launch.**
9. **Refinements & UI/UX polish (owner, 2026-10-14 — documented only, starts after the system is complete)** — richer Admin home, teachers/students/guardians management pages, notifications inbox, teacher performance page, calendar views for all roles, deductions & bonuses page, assignments fixes. Details: `docs/specs/phase-09-refinements.md`. PROPOSAL until confirmed; nothing is built early.

**Dashboards UI/UX (Section 21)** is a cross-cutting track: it starts right after Phase 0 and each role's screens are built on the seeded real data, in parallel with the backend phases.

Each phase has a living spec file under `docs/specs/` (INSTRUCTIONS.md Section 22).

---

## 14. Timeline — delivery in stages (owner, 2026-09-29)

- **The client receives the system in stages** (CONFIRMED). Stage boundaries and dates are OPEN. PROPOSAL: Stage 1 = Phases 1–3; Stage 2 = Phases 4–5; Stage 3 = Phases 6–7; Phase 8 spans all.
- **Effort estimate (PROPOSAL, after removing the Zoom API/WebSocket/reconciliation, embedded Zoom and recordings):** about **70–110 focused hours** with AI writing much of the code. At 6–12 h/week that is about **9–14 weeks**. The original client target of 4–6 weeks needs roughly 20–30 h/week.
- The staged plan and dates still need to be agreed with Alaa/Zarabicschool. The gateway/renewal work (6b), the Supervisor role and the full schema-first step add roughly 25–40 focused hours to the estimate above (PROPOSAL, not agreed).

---

## 15. Learning Path Integration — LIVE STATUS

1. ✅ JavaScript fundamentals/internals — completed
2. 🔶 Testing fundamentals + Jest — Jest done; React Testing Library in progress
3. ⬜ Git workflow/security → DSA → TypeScript → Advanced React/Node/Prisma deepening → Next.js full-stack → security/performance/accessibility/deployment

The project must not become an excuse to skip fundamentals. When a task needs an unmastered concept: explain it → show why the project needs it → let the owner attempt/reason → AI accelerates implementation → verification checkpoint.

---

## 16. Definition of Success

**Product:** Zarabicschool can run live classes (through Zoom links), scheduling, report-based attendance, approval-triggered hourly teacher pay, prepaid student credits paid online (Paymob EGP + a USD gateway, automatic monthly renewal), and the reports/evaluation loop — end to end, for real.

**Developer:** the owner can explain the report-to-payment transaction and its double-payment protections, the auth/onboarding flow, the database schema's shape, and what AI generated vs. what he decided and why — for every non-trivial piece.

---

## 17. Decisions & environment (reconciled 2026-10-07)

### Status table
| Topic | Status |
|---|---|
| Zoom = manual links pasted by Admin; **no Zoom API, no WebSocket, no embedded interface, no recordings** | CONFIRMED |
| Attendance / "session happened" = the teacher's report | CONFIRMED (safeguards in Section 6 are PROPOSAL) |
| Teacher salary rises only when Admin/Supervisor APPROVES her report on the student (submission alone moves nothing) | CONFIRMED |
| Teacher pay = hourly × scheduled duration; overtime decided by Admin from the report | CONFIRMED |
| Student credits = prepaid sessions, any subject/teacher: monthly plan (8/month, no rollover) or pay-per-session (never expires) | CONFIRMED |
| Dual append-only ledgers, multi-currency, manual conversion | CONFIRMED |
| Outage/absence request form in MVP; Admin coordinates humanly | CONFIRMED |
| Red mark = late session report only | CONFIRMED; timing PROPOSAL |
| Student evaluation MANDATORY; the student fills it; never blocks sessions or pay | CONFIRMED (2026-10-07) |
| WhatsApp = OpenWA behind `MessagingProvider` | CONFIRMED |
| SMS fallback | Post-MVP, may never be built — CONFIRMED |
| Three application forms and their flow | CONFIRMED (fields OPEN) |
| Auth = NextAuth only, forced password change, no self-reset, login rate limit | CONFIRMED |
| Supabase Postgres; private file storage on Cloudinary (switched 2026-10-25; legacy Supabase Storage rows read-only) | CONFIRMED |
| Delivery to the client in stages | CONFIRMED (boundaries OPEN) |
| Hosting | Production: OPEN until deployment. Temporary staging for testers (owner, 2026-10-30): the owner's PC behind an ngrok static free domain, separate demo database, `next start` + a separate worker, WhatsApp/Paymob off (`docs/specs/staging-runbook.md`, D95) — not the production decision |
| ~~**Free trial session** (owner, 2026-10-14) — reverses the earlier "no trial-session type"; scheduled for Phase 9, NOT in Phases 5–6; teacher pay/limits for trials OPEN~~ **SUPERSEDED by D15 on 2026-10-27; D15 is itself superseded by the owner's 2026-11-30/2026-12-01 Free Trial authorization and eligibility rules.** | SUPERSEDED |
| Scheduler for timed jobs = database-polling worker (no Redis) | CONFIRMED (2026-10-06) |
| Reports per student (also in groups); teacher report visible to guardian + Admin; student evaluation visible to Admin only | CONFIRMED; the historical "no trial sessions" wording was superseded by the 2026-11-30/2026-12-01 Free Trial authorization |
| Report availability timing | PROPOSAL (after scheduled end) |
| SaaS conversion after the Zarabicschool delivery | CONFIRMED as a plan (Section 19); nothing built now |
| Teacher hourly rate storage (table recommended) | OPEN — owner to choose |
| Login identifier = username | CONFIRMED (2026-10-07) |
| Zoom cost conversation with Alaa | Done (owner, 2026-10-07). Practical note: free Zoom hosts have a 40-minute meeting limit and one host account cannot run many meetings at once — verify the academy's Zoom plan; the platform will warn when two overlapping sessions share the same join link |
| Payment gateway added; student payments in USD; automatic monthly/yearly renewal | CONFIRMED (owner, 2026-10-06) |
| Academy bears all fees, refunds, chargebacks and platform subscriptions | CONFIRMED by owner (agreed with Alaa; get it in writing) |
| Paymob for EGP; **Dodo Payments for USD** (Merchant of Record) | **CONFLICT (flagged 2026-10-18): §20.3 records Dodo as chosen (owner, 2026-10-07) while §7 item 9 (owner, 2026-10-14) says Dodo vs Xpay is still being evaluated — the owner must resolve this; do not decide it in code**; Dodo payout/KYC/recurring-charge capability to verify (Section 20.3) |
| Payer picks EGP/USD at checkout; money arrives in the currency paid | CONFIRMED requirement; provider settlement behaviour to verify |
| Monthly plan 8 sessions, no rollover; tiers; pay-per-session never expires; Admin price in one currency + Admin exchange rate | CONFIRMED |
| Failed renewal = grace (default 3 days) then block new scheduling only | CONFIRMED |
| Plans: **monthly AND annual** subscriptions (multiple tiers, e.g. 8 / 10 sessions) plus pay-per-session (any number up to the max, never expires). **Annual = the same monthly allotment (e.g. 8 per month, no rollover) paid once a year** | CONFIRMED (owner, 2026-10-07) |
| Supervisor = Admin minus money and minus privileged-account creation and managing Admin accounts; may approve reports and applications | CONFIRMED (Section 4) |
| Money moves only after Admin/Supervisor approves the report | CONFIRMED (Section 7) |
| Scheduling blocked at zero credits; audited Admin/Supervisor override | CONFIRMED |
| Teacher payout monthly (Admin closes payroll) | CONFIRMED |
| Guardian WhatsApp on report approval; 2h reminder to teacher+student+guardian | CONFIRMED |
| Attachments: images + PDF (+ audio for report attachments, owner 2026-10-25), 10 MB, private (Cloudinary) | CONFIRMED |
| Class remark list (editable) | CONFIRMED |
| No mock data: full schema first, full seed, UI on real data | CONFIRMED (Section 13/21) |
| OpenWA credential delivery implemented now | CONFIRMED (Section 5) |
| Dashboards UI/UX pass, built on the real seeded database (no mock data) | CONFIRMED as next work; details PROPOSAL (Section 21) |
| Report visibility/delivery on SUBMIT: guardian + student (per visibility rules) see the report immediately; WhatsApp notice on submit in the report's language; approval/rejection has no effect on visibility; approval concerns teacher pay only | CONFIRMED (owner, 2026-10-18) |
| No second WhatsApp for the same report after a rejection/correction (same row, latest content) | PROPOSAL |
| Monthly report = a NEW, separate report stream (fields in Section 9; no money/attendance/ledger/approval gate; unique per teacher/student/month; month must have started) | Stream CONFIRMED (owner, 2026-10-18); edit-window, reminder days and student-visibility rules PROPOSAL |
| Monthly report teacher edit window = 7 days after submission, then locked | PROPOSAL |
| Monthly report missing-report reminders on the 1st and 3rd of the month (DB-polling worker) | PROPOSAL |
| Monthly report student-with-guardian visibility = only "key learning objectives for next month" | PROPOSAL |
| Report languages ar/en/fr/de/tr on the student (default ar; Admin/Supervisor edit; per-report `language`; form renders in the report language; no machine translation; class-remark list with per-language labels) | CONFIRMED (client requirement, 2026-10-18); fr/de/tr as site UI languages OUT of scope |
| Rejection counter on reports (increment per rejection; visible to Admin/Supervisor on the report + per-teacher summary); NO automatic red mark, NO automatic penalty; red mark stays for LATE reports only | PROPOSAL (counter); red-mark scope CONFIRMED |
| Student WITH a guardian has no finance access at all (server-enforced 403/404; remaining-sessions count allowed); adult student without a guardian pays for himself | CONFIRMED (owner, 2026-10-18) |
| Admin/Supervisor session-detail page: read-only side-by-side report + evaluation(s) + attendance + settlement history; the system never compares/detects conflicts/decides | CONFIRMED (owner, 2026-10-18); evaluations panel arrives with Phase 7 |
| Stitch design folder (`docs/stitch_zarabicschool_edtech_management_platform/`) = the UI/UX reference; tokens only, never pasted HTML; confirmed decisions beat the screens; no Dean role / no override; join-button minutes come from `lib/config/session-join.ts` | CONFIRMED (owner, 2026-10-18) |
| Fake messaging provider removed; OpenWA is the only production provider; missing OPENWA_* config = redacted FAILED `notification_jobs` row, no crash, no rollback | CONFIRMED (owner, 2026-10-18) |
| Phase 9 additions scheduled for Phase 9 (documented in phase-09-refinements.md, NOT built early): 9.9 timezone by country; 9.10 join window 30 minutes before start (changes the Phase 4 constant when its time comes) | Owner decisions 2026-10-18; scheduled for Phase 9 |

### Environment variable names (names only — never values in docs or Git)
`DATABASE_URL`, `DIRECT_URL`, `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID`, `NEXTAUTH_SECRET`.
- Proposed by the coding agent for the first seed (names only): `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` (the code uses `SEED_ADMIN_USERNAME`, matching the username login).
- **Gap:** `.env.example` does not yet list `OPENWA_URL`, `OPENWA_API_KEY`, `OPENWA_SESSION_ID` — add them (names only) when the OpenWA provider is built.
- Gateway variables: **verified against the implementation (2026-10-20, Phase 6b)** — the Paymob code (`webapp/lib/payments/paymob.ts`) reads exactly `PAYMOB_API_URL`, `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID_EGP`, `PAYMOB_IFRAME_ID_EGP`, `PAYMOB_HMAC_SECRET`; `.env.example` now lists these names (the earlier `PAYMOB_PUBLICKEY`/`PAYMOB_SECRETKEY`/`PAYMOB_HMAC`/`PAYMOB_INTEGRATION_ID` entries were unused by code and removed from the example). For the USD gateway `USD_GATEWAY_API_KEY`, `USD_GATEWAY_WEBHOOK_SECRET` stay placeholders until the provider is chosen.
- **Removed:** all `ZOOM_*` variables (no Zoom API any more — delete them from `.env` too), `JWT_SECRET`, official-WhatsApp variables, webhook secret.
- To be added when their phase starts (names to confirm then): file storage: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (2026-10-25; `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_STORAGE_BUCKET` remain only for legacy reads). No Redis (database-polling worker is confirmed).
- `.env` is never committed; `.env.example` contains names only.
- **Action:** secrets exposed during setup (database password, Zoom client secret, auth secret) must be rotated before any real data is stored (tracked in PROGRESS.md).

---

## 18. MVP cut line & Post-MVP backlog (working agreement 2026-09-29)

We build the **MVP only**. Anything disproportionately large is **documented in the phase spec files under "Deferred / Post-MVP" and implemented only when its time comes** — never silently dropped, never silently built early.

- **OUT OF SCOPE (owner):** embedded Zoom interface, recordings/replay, Zoom API.
- **MOVED INTO SCOPE (owner, 2026-10-06):** payment gateway with automatic recurring billing (Section 20); Supervisor role (Section 4); OpenWA credential delivery now (Section 5).
- **DEFERRED (owner):** SMS fallback (may never be built).
- **DEFERRED (owner, 2026-10-30):** Teacher advance (سلفة): request + Admin approval + repayment — deferred; repayment policy (full deduction vs installments, teacher leaving with an outstanding advance) must be decided by the owner before any build. Until then, money the Academy lends outside the system is recorded with the existing payroll entries only — a `DISBURSEMENT` when it is paid out and an `ADMIN_ADJUSTMENT` when it is repaid — each with a written reason; no new mechanism.
- **DEFERRED — documented for later:** Zoom API verification layer (real attendance proof from Zoom events, join/leave alerts, automatic checks against the teacher's report); student/guardian "dispute this attendance" button.
- **CANDIDATES to defer (PROPOSAL — owner decides):** low-balance alert; the post-session student evaluation prompt; announcements; recurring-schedule editing tools beyond generation; estimated-salary widget; activation-link credential flow.
- Everything in Section 11's "explicitly out of MVP" list stays out.

---

## 19. Product roadmap — SaaS after delivery (owner, 2026-09-29)

- **Plan:** first deliver the simple single-tenant system to Zarabicschool. **After that delivery** the product becomes a SaaS sold to other academies, like madarakeg.com. This is a **documented plan only — no SaaS work is done or scheduled now** (INSTRUCTIONS.md §9).
- **What the SaaS stage will need** (not estimated, not scheduled): real multi-tenancy (tenant context on every request, enforced and tested isolation, e.g. RLS with `SET LOCAL`), tenant onboarding and a super-admin, subscription plans and billing for academies, per-academy branding/domain/language/settings, per-academy WhatsApp number or provider, wallet payouts (the student-side payment gateway is already in scope — Section 20), automatic currency conversion, the optional Zoom API verification layer, SMS, stronger child-safety tooling, monitoring and support at scale, and legal documents (terms, privacy, data protection).
- **Cheap hygiene NOW so that conversion is not a rewrite:** `academy_id` on every tenant-owned table; no academy-specific constants hardcoded (brand text, currencies, rates) — keep them as configuration; decide consciously which uniqueness will be per academy later (PROPOSAL: `UNIQUE(academy_id, username)`); keep external providers behind interfaces; keep the money logic academy-agnostic.
- **Rule:** nothing from this list enters the MVP unless the owner moves it there.

---

## 20. Payment Gateways & Automatic Renewal (owner, 2026-10-06)

Supersedes the old "no payment gateway in MVP" lines. Moving it into scope was the owner's explicit decision.

### 20.1 Decisions — CONFIRMED by the owner
1. Online payment gateways are part of the platform. Students/guardians can be **anywhere in the world**.
2. **Two currencies: EGP and USD.** The payer chooses the currency at checkout; EGP → Paymob, USD → a second gateway. The money reaches the academy in the currency that was paid (EGP stays EGP, USD stays USD).
3. **Monthly subscription = 8 sessions per month, charged automatically every month, no rollover.** More than one plan/tier can exist (Admin-defined). Plus the **"على كيفك" pay-per-session** purchase (any number of sessions × the per-session price, never expires). Details: Section 7.
4. Prices are set by Admin in one currency and converted with an Admin-set exchange rate (snapshot stored on each invoice).
5. **The academy bears all financial costs** (agreed with Alaa; get it in writing): gateway fees, refunds, chargebacks, platform subscriptions. No fee is added to the payer's price; teacher pay is not reduced.
6. The payer for a minor is the guardian; an adult student without a guardian pays for themselves.
7. Failed renewal: a grace period (default 3 days, configurable), then only scheduling NEW sessions is blocked (20.6).
8. Provider choice (owner delegated it): **Paymob for EGP**, with a **second gateway for USD** next to it.

### 20.2 Why Paymob (EGP)
Egyptian, documented developer portal with an API explorer; a **Subscription Module** (weekly up to annual cycles) and card tokenization; refund/void via API; cards, wallets and installments for Egyptian payers; standard fee on its pricing page: 2.75% + 3 EGP per transaction. Good fit for Next.js route handlers + webhooks.
Caveats found in public pages (NOT verified with Paymob): third-party articles say Paymob settles only in local currency (EGP) — so it is **EGP-only** in our design; the pages disagree on settlement timing (weekly vs T+1).

### 20.3 The USD gateway — CHOSEN: Dodo Payments (owner, 2026-10-07), verification still required before any code
Stripe is not natively available for Egyptian merchants (it needs a foreign entity). Candidates for USD: a Merchant of Record (e.g. Paddle, Lemon Squeezy, Dodo Payments) or another provider with a USD settlement account. Not verified: payouts to Egypt, recurring support, fees, KYC. **Questions to put to every candidate and to Paymob:** does it settle USD as USD? payouts to an Egyptian bank/entity? stored-credential recurring charges + retry logic? webhook signature scheme? fees incl. refund/chargeback? sandbox? documents required?
Dodo's public docs list Egypt among payout countries and offer subscriptions as a Merchant of Record (fees quoted on its site: 4% + $0.40, +0.5% on subscriptions) — NOT verified with Dodo. Ask: payouts to an Egyptian bank in USD? KYC documents accepted? merchant-initiated recurring charges via API (see Renewals risk)? refund/chargeback fees? sandbox? Until answered, code only against our `PaymentProvider` interface and a fake provider; the USD path stays disabled.

### 20.4 Architecture (CONFIRMED approach, provider-independent)
- **Hosted checkout only.** Card data never touches our servers or logs; we store provider tokens/ids only.
- The **webhook is the source of truth**, not the browser return page.
- Flow: payer presses Pay → server creates the checkout using the amount **from the Invoice in our DB, never from the client** → provider page → provider calls our webhook → signature verified → ONE transaction: webhook event recorded + Invoice `PAID` + `SubscriptionLedger` `INITIAL_PURCHASE` (+N) → notifications after commit.
- **Renewals: CONFIRMED (owner, 2026-10-07, final) — provider-managed subscriptions.** The payment provider creates and charges each renewal, handles its supported retry logic, and sends the signed webhook that our system consumes. The subscription price is fixed for the subscriber when the subscription is created; Admin updates the plan price manually for new subscriptions when exchange rates change. Annual subscriptions are paid yearly while their monthly credit allotment is granted monthly by our system. Idempotency rules below still apply.
- **Idempotency (mandatory):** `UNIQUE(provider, provider_event_id)` on `WebhookEvents`; a duplicate event = "already processed". One renewal Invoice per (subscription, period).
- Tables (PROPOSAL — created in Phase 0): `BillingPlans` (Admin-defined; sessions per month, price in base currency), `ExchangeRates`, `BillingSubscriptions` (payer, plan, currency, status ACTIVE|PAST_DUE|CANCELED, provider ids, current_period_end), `WebhookEvents`; on `Invoices`: `source` (GATEWAY|MANUAL), `provider`, `provider_payment_id`, `gateway_fee_minor`, `exchange_rate_snapshot`.
- Webhook endpoint: no session auth; signature + replay window; rate-limited; never logs card, name or phone data.
- Refunds/chargebacks → `REFUND` / `ADMIN_ADJUSTMENT` entries, never edits. Only Admin issues refunds.

### 20.5 Consent and cancellation
Explicit consent to automatic renewal at the first payment; the guardian can cancel from their dashboard; a WhatsApp reminder before each renewal. Existing subscribers keep their agreed subscription price; manually changed plan prices apply to new subscriptions. Terms/refund-policy wording is written by the academy, not invented by us.

### 20.6 Failed renewal
Provider retry (if any) → WhatsApp to the guardian and Admin → status `PAST_DUE` → after the grace period only **new** scheduling is blocked. Sessions already scheduled, reports, and teacher pay are never affected.

### 20.7 Tests required (Phase 6b)
Duplicate webhook; bad signature; amount mismatch vs Invoice; webhook before the Invoice exists; renewal success/failure; exchange-rate snapshot; rollback when the ledger insert fails; expiry entry at period end; refund entry; concurrent webhooks. The provider is mocked only at the HTTP boundary; the database is real.

---

## 21. Dashboards UI/UX plan (owner, 2026-10-06)

### 21.1 Rule
**No mock data.** Screens read the real seeded database (Phase 0). A thin typed data layer (`lib/data/*`, server-side queries per dashboard) is written by the backend side; the UI agent only renders what those functions return. If a function does not exist yet, the UI agent asks for it — it does not invent fake data.

### 21.2 Where we are
Four role dashboards exist as shells with empty cards; the only real admin screen is the applications inbox/detail/approve flow. Landing page and application forms are real.

### 21.3 Approach (PROPOSAL)
- One strong UI model builds all dashboards, one role per session, after Phase 0 is seeded.
- Shared **app shell**: sidebar (desktop) / drawer or bottom bar (mobile), RTL-first, role-based navigation, locale switcher, user menu; brand tokens (Navy/Emerald/Gold; Cairo/Tajawal/Montserrat).
- Every screen: loading, empty and error states; keyboard + screen-reader basics; mobile-first (the teacher dashboard above all).
- Done = the owner can click through every role on seeded data in Arabic and English, at mobile and desktop width.

### 21.4 First-screen content per role (from Sections 4–9, 20)
- **Admin:** pending applications, today's sessions, reports waiting approval, outage requests, failed/pending renewals and invoices, payroll balances per currency, teacher red marks, announcements.
- **Supervisor:** same as Admin without any money widgets and with account management limited to existing non-Admin users in the same academy.
- **Teacher:** today's classes (student, time, subject, duration, status, Zoom button, report icon only after the end), total/done/remaining sessions, attended %, approved earnings per currency (+ pending-approval amount, PROPOSAL), late-report warnings.
- **Guardian:** one card per child (next session, remaining sessions, last approved report), subscription status + next renewal date + cancel action, invoices, announcements.
- **Student:** upcoming sessions with the Zoom button, attendance history, homework and notes from reports, remaining sessions (adult student without guardian also sees invoices).
### 21.5 Rules for the UI agent

Only UI files (`app/**`, `app/_components/**`, `messages/*.json`). Do not touch `prisma/**`, `lib/auth.ts`, `lib/dal.ts`, `proxy.ts`, or API routes. No new dependencies without asking. Money is shown from integer minor units formatted per currency. Supervisor views must not receive money fields at all (the data layer omits them).
*(Note, 2026-10-18: this rule governs UI-only agent passes. The Session 1 dashboards pass was explicitly owner-authorized as full-stack, so it also touches server files under the same invariants.)*

### 21.6 Stitch screen → role inventory (verified 2026-10-18)

The Stitch export has 31 screen folders (screenshot + `code.html`; `zarabicschool_11` is screenshot-only) plus `academic_precision/DESIGN.md`. Screens are DESIGN REFERENCE ONLY (Section 2). Map:

| Screens | Role / surface |
|---|---|
| `zarabicschool_1, 2, 3, 5, 8` | Landing + applications (public marketing) |
| `zarabicschool_4, 6, 7` | Guardian / student / teacher application forms |
| `zarabicschool_9, 10` | Login + forced password change |
| `admin_operations_dashboard` | Admin dashboard |
| `applications_account_provisioning` | Admin: applications review + account provisioning |
| `people_accounts_directory_zarabicschool` | Admin: people/accounts directory |
| `schedule_live_sessions` | Admin: schedule + live sessions management |
| `recurring_session_provisioning_zarabicschool` | Admin: recurring session provisioning |
| `absence_replacement_management_zarabicschool` | Admin: absence/replacement management |
| `report_approval_queue` | Admin/Supervisor: report approval queue |
| `billing_plan_configuration_suite`, `financials_subscriptions_invoicing_suite`, `monthly_payroll_closing_treasury_suite`, `teacher_payroll_hourly_rates_suite` | Admin-only finance suites (Supervisor never sees these) |
| `supervisor_operations_dashboard_zarabicschool` | Supervisor dashboard (money widgets removed) |
| `zarabicschool_11` (screenshot only), `12`, `13`, `14` | Teacher: dashboard, schedule, End-class report form, earnings |
| `zarabicschool_15`, `16` | Guardian: children, child report + plan |
| `zarabicschool_17`, `18`, `19` | Student: session evaluation, dashboard |

Where a feature has no screen (e.g. the monthly-report form, the report-language selector), derive it from the closest screen and the same tokens — do not invent a new style. Conflict rules (confirmed decisions beat the screens): there is **no Dean role and no override** — approval is Admin/Supervisor only (`submitted → approved/rejected`), keep the stepped-progress look but relabel to our states; the "Enter Classroom" T-minus figure comes from `lib/config/session-join.ts` (currently 15; the owner changes it to 30 in Phase 9 item 9.10), never hardcoded in UI text; student screens must not show prices/invoices/balances/pay actions for a student with a guardian (remaining-sessions count allowed); money widgets on Supervisor screens are removed; demo names/numbers are placeholders — render real data.

### 21.7 Deferred dashboard improvements (owner, 2026-11-29)

**Status: Recorded for future work. Implementation is deferred.** See [Deferred dashboard improvements](specs/deferred-dashboard-improvements.md).

- **Teacher:** My Day view for the next class, Zoom, latest homework, outstanding and returned reports, draft recovery, personal earnings, and class change or issue requests.
- **Supervisor:** Daily Operations view for upcoming classes missing Zoom links, overdue reports, and pending rescheduling requests, with direct links to resolve them. Financial fields remain Admin-only on staff dashboards.
- **Admin:** Academy Dashboard for overdue invoices, low lesson credits, teacher payouts, and recorded WhatsApp delivery failures.
- **Admin and Supervisor:** session history for schedule and Zoom edits, report reviews, and recorded WhatsApp notification status.
- **Student and Guardian:** a single view for the next class, homework, and remaining lesson credits, subject to the existing account and billing permissions.

Proposed starting point: the Supervisor's missing-Zoom-link queue, followed by Admin financial follow-up. Start the Teacher view with the next class and reports requiring action.
