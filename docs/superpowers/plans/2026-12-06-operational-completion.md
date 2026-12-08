# Operational Improvements and UI Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the owner's 2026-12-06 "Operational Improvements & Final UI Completion" directive on the existing branch without breaking approved behavior.

**Architecture:** Extend the existing modules in place. PayrollLedger is still the only money source. The DB-polling worker and `NotificationJob.kind` (a string column) carry new WhatsApp kinds without schema changes. Time display moves behind one helper in `lib/schedules/display.ts`.

**Tech Stack:** Next.js 16 App Router, next-intl, Prisma, Jest (mocked prisma), Tailwind tokens (`z-card`, `badge`, `btn`).

**Spec:** the owner directive pasted on 2026-12-06 ("ZarabicSchool — Operational Improvements & Final UI Completion"), read together with `docs/context/BUSINESS_RULES.md`, `docs/context/DECISIONS.md` and `docs/CONTEXT.md`.

## Global Constraints

- Do not run E2E, Playwright or browser automation. Use only unit/integration tests, `tsc`, ESLint and `next build` (dummy DB URLs, `TEST_ALLOWED_DB_HOST=127.0.0.1`).
- No overtime. No new payroll rules. Currencies are never summed together.
- Supervisor surfaces stay finance-free. Every visible action calls a real backend.
- Make no schema change unless a task says so. No destructive migration, no production data, no commit/push/deploy.
- Display times in 12-hour format: EN `10:30 AM`, AR `10:30 ص`. Storage stays UTC/ISO.
- Do not invent business meaning. The rescheduling "7-day rule" and "one-month grace" are not found in docs or code, so they are recorded as owner questions and not implemented.

## Audit findings that shape the tasks

| Area | Existing | Gap closed here |
|---|---|---|
| Payroll | Whole-ledger `groupBy` summary (the 100-row bug was fixed in the last batch) | Month by *session date*; today's earnings; today's hours |
| Daily digest | `DAILY_SCHEDULE` at local midnight until 08:00 | None (do not duplicate) |
| T−120 / T+3 / T+10 | Implemented with send-time validity checks | None |
| Report reminders | Per-session `REPORT_REMINDER` (end), follow-up (+15 m), flag (+30 m) | New consolidated `TEACHER_REPORT_DIGEST` after the last session of the teacher's day |
| Session report deadline | None enforced | 7 days after the scheduled end (first submissions) |
| Reschedule | PATCH moves pending jobs by the delta; cancel cancels pending jobs | Audited; documented |
| Auth | 8 h / 30 d policy, `sessionVersion`, Admin revoke, password and deactivation bumps | Self-service "sign out of all devices" |
| Identity | Phone match filtered by role, but email match is cross-role | Same-role matching only (owner §7) |
| Time display | ~40 ad-hoc `Intl.DateTimeFormat` calls, many 24-hour (`en-GB`) | One helper and a sweep |

## Review Focus

- A teacher whose last session is cancelled or rescheduled must not get a digest built from stale data. The digest is composed at send time and skipped when nothing is missing.
- A session that crosses local midnight belongs to the local day of its start.
- A rejected report's resubmission after 7 days must stay possible. Only first submissions close.
- Arabic 12-hour times must not mix digit systems inside one string.
- "Sign out of all devices" must also end the current session and record a security event.

---

### Task 1: Pre-existing failing unit tests
Fix `trial-admin-management` (jsdom `scrollIntoView`) and `trial-eligibility` (mock shape) without weakening assertions.

### Task 2: Same-role identity review
`resolveApplicationIdentityReview` matches phone and email only against users with the applicant's role. A phone match no longer requires an email match. Tests assert the `where` clauses.

### Task 3: Payroll by session date
`getTeacherEarningsSummary` adds `todayEarnedMinor` and `todayPaidMinutes`. Month and today use SESSION_CREDIT by `session.scheduledStart` and ADMIN_ADJUSTMENT by `createdAt`, both in the teacher's zone. The UI shows today's earnings.

### Task 4: 12-hour time helper and sweep
`formatTime(instant, timeZone, locale)` and `dateTimeFormatter(locale, timeZone, options)` in `lib/schedules/display.ts` force `hour12: true`, a two-digit hour and Latin digits in Arabic. Every user-facing call site that shows a time uses them.

### Task 5: Consolidated teacher report reminder
`planTeacherReportDigests(now)` creates one `TEACHER_REPORT_DIGEST` job per teacher and local date, 30 minutes after that day's last non-cancelled session ends. At send time, `buildTeacherReportDigest` lists every missing session report still inside the 7-day window (student, subject, time, link). It returns null (→ CANCELLED) when nothing is missing.

### Task 6: Session report submission window
The POST report route refuses a first submission more than 7 days after `scheduledEnd` (409 `REPORT_WINDOW_CLOSED`). Resubmission of a REJECTED report stays open.

### Task 7: Sign out of all devices
`POST /api/auth/sessions/revoke-all` bumps the caller's `sessionVersion`, records `SESSIONS_REVOKED` (actor = target), and the account page button then signs out.

### Task 8: Dashboard gaps
Each role home shows "what needs attention today". The items that were still missing are listed in `docs/context/PAGE_INVENTORY.md`.

### Task 9: Documentation
Write `EXPIRATION_RULES.md` and `PAGE_INVENTORY.md`, and update BUSINESS_RULES, DECISIONS and HANDOFF with test results and owner questions.
