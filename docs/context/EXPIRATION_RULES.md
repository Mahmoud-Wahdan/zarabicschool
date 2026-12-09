# Expiration and Lifecycle Rules

Source: the owner directive of 2026-12-06 ("Operational Improvements & Final UI Completion", §4), checked against the code on `remove_overTime_addsomeFetueres`. Each row says what the code does now. Expired and historical rows are never deleted. Lists hide them, and they stay in the database for audit.

| Item | Approved rule | Current behavior | Where |
|---|---|---|---|
| Session report submission | 7 days from the session | **Implemented 2026-12-06.** A first submission more than 7 days after `scheduledEnd` returns 409 `REPORT_WINDOW_CLOSED`. A REJECTED report can still be corrected after the window, so review and payroll can finish. The teacher's "reports to write" list drops expired missing items. The consolidated WhatsApp reminder lists only reports inside the window. | `lib/reports/deadlines.ts`, `app/api/sessions/[id]/students/[studentId]/report/route.ts`, `lib/dashboard/teacher-overview.ts` |
| Monthly report submission | First 7 days of the following month | **Implemented 2026-12-06.** A new report is accepted only for the previous month, on local days 1–7 in the teacher's zone (409 `MONTHLY_REPORT_WINDOW_CLOSED`). Editing keeps the existing 7-day edit window after the first submission. The teacher page shows the window and hides "write" links when it is closed. The existing reminders (1st and 3rd) and flag (4th–7th) fall inside the window. | `lib/reports/month-key.ts` (`monthlySubmissionOpen`), `app/api/monthly-reports/route.ts`, `app/[locale]/teacher/monthly-reports/page.tsx` |
| Report approval | 7-day policy | No deadline existed before. **Implemented as visibility only:** Admin and Supervisor homes count SUBMITTED reports waiting more than 7 days since `submittedAt` (a resubmission restarts the count). Nothing is approved or rejected automatically. **Owner question:** what should happen on day 7? | `lib/dashboard/operations-queues.ts` (`getStaffFollowUps`) |
| Join action | Removed after the session is joined and the report approved; secure join windows preserved | Unchanged and re-verified 2026-12-09 (final directive §8: no new expiry policy). The join button and `/api/sessions/{id}/join` work only while the session is SCHEDULED and inside the join window (N minutes before the start until the scheduled end); join clicks stay recorded in `session_join_clicks`. WhatsApp messages carry only the platform join link, never a Zoom link. | `lib/config/session-join.ts`, `app/api/sessions/[id]/join/route.ts` |
| Missed session | Scheduled end passed and no participant joined | **Implemented (Batch 5 B5-06).** The worker marks a SCHEDULED session MISSED (`missed_source = AUTO`) after its end when nobody clicked the platform join link and no report exists, only for sessions that ended after the per-academy activation time (`academy_settings.auto_missed_active_from`). Reversible: a report inside the 7-day window restores it. Trials go to REVIEW_REQUIRED instead (E1). The lesson stays reserved for a makeup (E2). | `lib/worker/auto-missed.ts` |
| Report reopening | 7 days to correct after an approved reopening | **Implemented (Batch 5 B5-07).** An expired first submission needs a staff-approved reopening (deadline set on approval); an approved report reopened for correction has a 7-day `reopen_deadline`; re-approval never settles again. | `lib/reports/reopening.ts` |
| Makeup window | One calendar month from the original date | **Implemented (Batch 5 B5-02/B5-04)** in the academy time zone; attempts never extend it; Admin override with a reason. | `lib/scheduling/reschedule-window.ts`, `lib/scheduling/makeup.ts` |
| Missing-report digest | 11:00 PM | **Academy time zone (final directive D6, 2026-12-09)**, once per teacher per academy-local date, only when reports are missing inside their 7-day window. | `lib/notifications/report-digest.ts` |
| Free Trial | One entitlement, consumed on eligible completion | Existing (TD-TR-01..08). Cancelling or rescheduling keeps the entitlement. | `lib/trials/*` |
| Ordinary prepaid packages | No time-based expiry | Pay-per-session credits never expire. Monthly and annual **plans** still expire unused sessions at period end, under the confirmed CONTEXT §6 rule. **Owner question:** confirm that "ordinary prepaid packages" means pay-per-session only. | `lib/billing/pay-per-session.ts`, `lib/worker/credits.ts` |
| Invoices | No automatic expiry | Satisfied. `InvoiceStatus` has no expired state, and no job cancels invoices by age. | `prisma/schema.prisma` |
| Payment links | 7 days, within provider limits | **Implemented (Batch 5 B5-10).** Each link sent by WhatsApp is an `invoice_payment_links` row valid 7 days; a resend revokes older links. An expired link is refused with a replacement action; a valid late provider payment is settled once and flagged `PAID_AFTER_LINK_EXPIRY`. The Paymob payment key still lasts 1 hour from the click. | `invoice_payment_links`, `app/api/invoices/[id]/send-link/route.ts` |
| OTP | 15 minutes | OTP is not implemented (TD-02). Apply the 15-minute expiry when the OTP layer (`docs/specs/otp-layer-plan.md`) is authorized. | — |
| Applications | No automatic expiry | Satisfied. No job changes applications by age. | — |
| Password reset | No business expiry; tokens temporary and single-use | There is no self-service reset token. Admin and Supervisor reset passwords directly, which forces a password change and bumps `sessionVersion`. If token reset is added, tokens must be single-use and short-lived. | `app/api/admin/users/[id]/password/route.ts` |
| Monthly report editing | (existing) | 7 days after the first submission, then locked (CONTEXT §9). | `lib/reports/monthly.ts` |
| Evaluation editing | (existing) | 24-hour edit window (existing rule). | `lib/evaluations/service.ts` |
| Renewal grace | (existing) | `billing.renewal_grace_days`, default 3 (D96). Only new bookings are blocked after the grace period. | `app/api/admin/settings/renewal-grace-days` |

## Authentication session durations (preserved)

| Case | Duration | Where |
|---|---|---|
| Normal sign-in | 8 h | `NORMAL_SESSION_MAX_AGE_SECONDS` |
| Remember me (Teacher, Student, Guardian) | 30 days | `REMEMBERED_SESSION_MAX_AGE_SECONDS` |
| Admin, Supervisor | 8 h, never extended | `getSessionMaxAge` |
| Forced password change | 8 h, never extended | `getSessionMaxAge` |

The expiry slides: every JWT refresh restarts the period. Each request checks `sessionVersion` and `isActive` against the database. Version bumps come from a password change, an Admin password reset, deactivation, Admin revocation and the new self-service "Sign out of all devices". Each records a `UserSecurityEvent`. **Recommendation, not implemented:** an absolute cap plus an idle timeout for Admin and Supervisor sessions, such as 30 minutes idle within the 8-hour cap. The owner must approve the values first.
