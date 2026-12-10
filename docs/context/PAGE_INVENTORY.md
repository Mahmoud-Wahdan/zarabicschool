# Page Inventory and Improvement Register

Snapshot: 2026-12-06, branch `remove_overTime_addsomeFetueres`. This register covers 75 `page.tsx` routes under `webapp/app/[locale]`.

**How it was reviewed:** static source review only. The owner deferred all browser, E2E and Playwright checks, so no page was rendered at 390px or 1440px, or in RTL or LTR, during this pass. The Impeccable detector ran in regex mode, which undercounts: element rules such as contrast and tiny text need a rendered page. Visual sign-off is still open.

**Shared baseline:** every role area has loading and error states, either its own (`admin`, `teacher`, `student`, `guardian`) or the `[locale]` fallbacks (`supervisor`, `account`, `notifications`). Pages use the shared `DashboardShell`, `PageHeader`, `EmptyState`, `z-card`/`btn`/`badge` tokens and next-intl AR/EN copy. All displayed times now go through `lib/schedules/display.ts` (12-hour).

## Role homes

| Route | Status after this pass | Remaining / notes |
|---|---|---|
| `/teacher` | Home (teacher audit, 2026-12-10): greeting with date and zone; next class with countdown and join; today's classes, each with one state and its action (join / write report); reports to write (inside the 7-day window) and missing monthly reports; missing Zoom links; one "due to you now" line linking to My earnings; a 7-day strip opening days on My Schedule; announcements. The analytics table and the embedded calendar moved out. | Jest page test + browser check at 390/1440, ar/en. |
| `/admin` | Money: revenue, today's payments, unpaid and failed payments, past-due renewals. Then teacher payroll owed, late classes, **ended without anyone joining**, needs-you rows (reports, **reports waiting over 7 days**, applications, requests, complaints), trials with conversion, low-credit packages, WhatsApp failures. | Visual check. |
| `/supervisor` | Late classes, **ended without anyone joining**, needs-you rows (reports, **overdue reviews**, requests, schedule changes, complaints), Zoom alerts, trials, teacher flags. No money. | Applications stay Admin-only (owner question). |
| `/student` | Next class and join, attendance, objectives, latest homework, week. Package and invoices only when the student pays for themself. | Visual check. |
| `/guardian` | One overview per child (next class and join, package, attendance, objectives, unpaid invoices). Then the selected child's trial card, latest report with **latest homework**, and activity. | Visual check. |

## Operations and management

| Area | Routes | Notes |
|---|---|---|
| Sessions and scheduling | `/admin/sessions`, `/admin/sessions/[id]`, `/admin/schedule`, `/admin/session-requests`, `/supervisor/session-requests`, `/teacher/sessions`, `/teacher/students/[studentId]/sessions`, `/student/sessions`, `/guardian/sessions` | Teacher My Schedule (2026-12-09): Today/Tomorrow by default, Date/Student filters, View → the student's own session history (server-scoped, paginated). Rescheduling now re-sends reminders that had already gone out with the old time. `datetime-local` inputs show the browser's own clock format, because a native control can't be forced to 12-hour. |
| Calendars | `/teacher/calendar` (redirects to My Schedule · Week since 2026-12-10), `/student/calendar`, `/guardian/calendar`, staff calendars | Week calendar and schedule board switched from `HH:mm` slices to 12-hour times. Teacher Week tab = the week/month/table calendar with 44px controls and a readable zone label. |
| Reports | `/admin/reports`, `/supervisor/reports`, `/teacher/sessions/[id]/report`, `/student/sessions/[id]/report`, `/*/reports`, `/*/monthly-reports`, `/teacher/monthly-reports/[studentId]` | New window errors are localized: `REPORT_WINDOW_CLOSED` and `MONTHLY_REPORT_WINDOW_CLOSED`. The monthly report form shows the server's English message for other errors; it predates this pass. |
| Teacher Reports (2026-12-10) | `/teacher/reports` (To write), `/teacher/monthly-reports`, `/teacher/attendance` (History), `/teacher/indicators` | One Reports section with four tabs. History: month-grouped rows, cancelled = no report needed, missing report links to its form. Indicators: three blocks, ratios in words, definitions folded. Monthly: month stepper capped at the current month, sent X of Y, an action or contact link on every row. |
| Payroll and money | `/teacher/payroll`, `/admin/payroll`, `/admin/financials`, `/admin/billing`, `/admin/invoices`, `/admin/renewals`, `/admin/payment-audit`, `/student/invoices`, `/guardian/invoices`, `/payments/paymob/return` | Teacher payroll uses whole-ledger sums. The payment-audit CSV export stays a plain download link. |
| Applications and trials | `/apply`, `/admin/applications`, `/admin/applications/[id]`, `/admin/trials` | Identity review now matches the same role only (owner §7). |
| People and settings | `/admin/users`, `/admin/students`, `/admin/teachers`, `/admin/guardians`, `/admin/assignments`, `/admin/enrollments`, `/admin/subjects`, `/admin/whatsapp`, `/admin/evaluations`, `/admin/performance`, `/admin/analytics`, `/admin/complaints*`, `/admin/announcements` | No change in this pass. Batch 5 (2026-12-09): new Admin-only `/admin/settings` (Academy settings: group sessions switch with the existing-bookings decision, group pay policy, academy time zone, links to the other academy settings); the group switch left `/admin/users`. |
| Account | `/account`, `/change-password`, `/login`, `/notifications`, `/announcements`, `/join-status`, `/complaints/new` | New "Signed-in devices" section on `/account` with a two-step "Sign out of all devices". Batch 5: `/account` moved to `PageHeader` + `z-card`; legacy `--line`/`--navy` classes removed app-wide. |
| Public | `/`, `/about`, `/contact`, `/privacy`, `/terms`, `/refund-policy`, `/service-delivery`, `/[...rest]` | No change. Pre-existing: `legal.terms.sections.3.body.1` exists only in English. |

## Known inconsistencies to address next (not done in this pass)

1. **Visual verification:** every page still needs AR and EN checks at 390px and 1440px.
2. **Mixed shell styling:** `/account` and some older pages use legacy `var(--line)`/`var(--navy)` classes instead of the `z-card` and typography tokens.
3. **Error copy:** several client forms show the server's English `message` instead of a localized message per code (monthly report form, some admin panels).
4. **Native date-time inputs:** a 12-hour picker would need a custom control, which is a design decision.
5. **Lint warnings:** 6 pre-existing ESLint warnings for unused variables and expressions: two unused icon imports in `apply/apply-form.tsx`, one in `lib/trials/requests.ts`, and three in two test files.
