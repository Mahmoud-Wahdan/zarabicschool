# WhatsApp Messages and Operational Dashboards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (owner said "proceed with implementation"; native execution in this session). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the agreed WhatsApp message improvements and turn the five role dashboards into operational workspaces, without new payroll/finance rules or browser testing.

**Architecture:** Message text stays in `composeJobMessage` (`lib/worker/notifications.ts`); new recipient context (student names) is loaded in the worker's existing job `select`. Dashboard data lives in `lib/dashboard/*` (server-only loaders + pure summarizers that are unit-tested); pages in `app/[locale]/<role>/page.tsx` render it with the existing `z-card`, `badge`, `btn`, `ActionRow`, `EmptyState` building blocks. Teacher money comes from one new ledger summary (`lib/payroll/teacher-summary.ts`) shared by the dashboard and `/teacher/payroll`.

**Tech Stack:** Next.js 16.4.3 (App Router, next-intl), Prisma, Jest (mocked Prisma), Tailwind tokens already in the app.

**Spec:** Owner instruction of 2026-12-06 (this conversation) + `docs/specs/deferred-dashboard-improvements.md` + Batch 1 entry in `docs/context/HANDOFF.md`.

## Global Constraints

- No E2E, Playwright or browser automation. Verify with Jest, `tsc --noEmit`, ESLint, `next build`.
- Payroll: the append-only `PayrollLedger` is the only source of truth. `SESSION_CREDIT > 0`, `ADMIN_ADJUSTMENT` signed, `DISBURSEMENT < 0`. Pending-approval estimate reuses `getUncreditedPendingSessions` / `getRatesForSessions` / `estimatePendingEarnings`. Never mix currencies.
- Supervisor surfaces never load or render money. Applications stay Admin-only (`proxy.ts` `rolesForRoute`), so they are not a Supervisor dashboard item (conflict recorded in `DECISIONS.md`).
- Reminder timing already done in `ffdc890`: T−120 `SESSION_REMINDER`, T+3 `TEACHER_LATE_START`, T+10 Admin alert, join window independent. Do not change scheduling, dedup keys, retry or delivery.
- WhatsApp never carries the raw Zoom link; only `sessionJoinPlatformUrl` while the join window is open.
- Arabic + English copy for every new string, in both `messages/ar.json` and `messages/en.json`; logical (start/end) spacing only.
- No overtime functionality. Keep `أحداث تشغيلية` and next-month objectives as they are.
- No migrations in this plan.

## Review Focus

- Teacher with more than 100 ledger rows: balance must come from an aggregate, not the 100-row history list (current `/teacher/payroll` bug).
- Teacher with entries in two currencies: every figure is per currency; none summed across.
- Guardian with two children in the same session/reminder: message names the children it concerns, not all of the guardian's children.
- Supervisor dashboard: no field from invoices, payroll or prices in the loaded data (test the loader's `select`).
- Empty academy / new teacher: every new section renders an empty state, not zeros dressed as data.

---

### Task 1: WhatsApp session messages carry who and how long

**Files:** Modify `lib/worker/notifications.ts` (job `select`, `JobWithRelations`, `composeJobMessage` session branch). Test: `tests/whatsapp-session-messages.test.ts`.

**Interfaces:** Produces `session.students?: { student: { userId: string; guardian: { userId: string } | null; user: { displayName: string } } }[]` on `JobWithRelations`.

- [ ] Failing tests (AR + EN) for `composeJobMessage`:
  - `SESSION_REMINDER` to a teacher lists student names and duration in minutes; to a student shows the teacher name; to a guardian shows only that guardian's children on the roster, and the teacher.
  - window closed at send → no link, "opens N minutes before"; window open → platform join link, never a Zoom URL.
  - `TEACHER_LATE_START` has a bold heading, subject, start time, students, and the join link; `TEACHER_LATE_START_ADMIN` has a heading, teacher, subject, time.
  - `TRIAL_SCHEDULED` to a guardian names the child.
- [ ] Implement: extend the worker `select` with `students: { select: { student: { select: { userId, guardian: { select: { userId } }, user: { select: { displayName } } } } } }`; add helper `rosterLine(job, language)` choosing names by recipient role.
- [ ] Run `npm test -- tests/whatsapp-session-messages.test.ts tests/session-reminder-timing.test.ts` → PASS.

### Task 2: Teacher earnings summary (single source) + Teacher dashboard finance first

**Files:** Create `lib/payroll/teacher-summary.ts`; modify `app/[locale]/teacher/payroll/page.tsx`, `app/[locale]/teacher/page.tsx`, both locale files. Test: `tests/teacher-earnings-summary.test.ts`.

**Interfaces:** Produces
- `summarizeLedger(rows: { entryType; currency; amountMinor: number; minutesCredited: number | null; inMonth: boolean }[]): TeacherCurrencySummary[]` (pure)
- `type TeacherCurrencySummary = { currency; balanceMinor; earnedMinor; paidMinor; monthEarnedMinor; monthPaidMinutes; pendingMinor }`
- `getTeacherEarningsSummary(academyId, teacherId, now, timeZone): Promise<{ currencies: TeacherCurrencySummary[]; pendingWithoutRate: number; status: "DUE" | "AWAITING_APPROVAL" | "SETTLED" | "NONE" }>` using `payrollLedger.groupBy` (all rows + month rows) and the existing pending estimate.
- [ ] Failing tests: balance = sum of all; paid = −sum(DISBURSEMENT); earned = credits + adjustments; month figures only from in-month rows; two currencies stay apart; status rules (balance>0 → DUE; else pending>0 → AWAITING_APPROVAL; else rows → SETTLED; else NONE).
- [ ] Implement; switch `/teacher/payroll` balance cards to the summary (fixes the 100-row cap); add the finance section at the top of the Teacher dashboard with link to `/teacher/payroll`.
- [ ] Teacher dashboard after finance: today's sessions (from existing calendar data), next session with countdown text + join, missing Zoom link on own upcoming sessions, reports to write (existing), monthly reports missing (existing).
- [ ] Run focused tests, `tsc`, ESLint.

### Task 3: Supervisor operational queues

**Files:** Create `lib/dashboard/operations-queues.ts`; modify `app/[locale]/supervisor/page.tsx`, locales. Test: `tests/operations-queues.test.ts`.

**Interfaces:** Produces `getOperationsQueues(academyId, now): Promise<{ trialRequests: number; trialsUpcoming: number; trialsNeedDecision: number; lateUnstarted: { id; scheduledStart; teacherName; subject }[] }>` — no money fields.
- [ ] Failing tests: counts filter by academy; late/unstarted = SCHEDULED, started ≥ `TEACHER_LATE_REMINDER_MINUTES` ago, not ended, teacher has no join click; `select` contains no money keys.
- [ ] Implement and render as an "Needs attention now" list above existing cards, linking to `/admin/trials` and `/admin/sessions?session=…`.

### Task 4: Admin daily administration

**Files:** Extend `lib/dashboard/admin-overview.ts`; modify `app/[locale]/admin/page.tsx`, locales. Test: `tests/admin-overview.test.ts`.

**Interfaces:** Produces `getAdminFollowUps(academyId, now)` → `{ payrollDue: { currency; amountMinor }[]; lowCredit: number; whatsappFailed24h: number; trials: { completed: number; converted: number } }`; today's revenue added to `getMonthMoney` as `today`.
- [ ] Failing tests for each figure's query shape and aggregation.
- [ ] Render in the Admin dashboard with links to `/admin/payroll`, `/admin/renewals`, `/admin/whatsapp`, `/admin/trials`. Reuse `getOperationsQueues` for operational issues.

### Task 5: Student and Guardian next steps

**Files:** Create `lib/dashboard/family-overview.ts`; modify student and guardian pages, locales. Test: `tests/family-overview.test.ts`.

**Interfaces:** Produces `remainingSessions(subscriptions)` (pure, reuses ledger `sessionsDelta` sum already used by guardian page) and `getChildOverview(studentId, now)` → next session + package status + attendance counts (last 30 days).
- [ ] Failing tests for remaining sessions and package state (ACTIVE/EXHAUSTED/none).
- [ ] Guardian: per-child next session with `SessionJoinLink`, remaining sessions, attendance, latest report, invoice status (`PENDING` count) — existing finance rules. Student: remaining sessions/package only when `studentFinanceBlocked` is false.

### Task 6: Documentation and final checks

- [ ] `DECISIONS.md`: Supervisor applications conflict; "trials awaiting confirmation" interpreted as trial sessions in `REVIEW_REQUIRED`.
- [ ] `HANDOFF.md` updated after each task; final `npm test` (full), `tsc --noEmit`, ESLint on changed files, `next build`, Impeccable detector on changed pages.
