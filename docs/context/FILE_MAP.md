# File Map

Paths are relative to the repository root.

| Area | Key paths |
|---|---|
| Project policies and durable context | `docs/CONTEXT.md`, `docs/INSTRUCTIONS.md`, `docs/specs/PROGRESS.md`, `docs/specs/phase-09-decisions.md` |
| Dashboard scope | `docs/specs/deferred-dashboard-improvements.md`, `webapp/app/[locale]/admin/page.tsx`, `webapp/app/[locale]/supervisor/page.tsx` |
| Teacher experience | `webapp/app/[locale]/teacher/page.tsx`, `webapp/lib/dashboard/teacher-overview.ts`, `webapp/app/[locale]/teacher/sessions/[id]/report/` |
| Student and Guardian experience | `webapp/app/[locale]/student/page.tsx`, `webapp/app/[locale]/guardian/page.tsx`, `webapp/lib/dashboard/student-overview.ts` |
| Session administration | `webapp/app/[locale]/admin/sessions/`, `webapp/app/api/sessions/`, `webapp/app/api/admin/enrollments/route.ts` |
| Reports and review | `webapp/app/api/sessions/[id]/students/[studentId]/report/route.ts`, `webapp/app/api/reports/[id]/review/route.ts`, `webapp/lib/reports/`, `webapp/app/_components/reports-queue/` |
| Attendance and settlement | `webapp/lib/attendance/`, `webapp/lib/reports/settlement-seam.ts`, `webapp/lib/credits/reservation.ts` |
| Free Trial domain and records | `webapp/lib/trials/`, `webapp/prisma/schema.prisma` (`TrialEntitlement`, `TrialBookingRequest`, `TrialSession`, `TrialEvent`, `TrialConversion`), `webapp/prisma/migrations/20261201120000_free_trial_workflow/` |
| Free Trial APIs and surfaces | `webapp/app/api/trials/route.ts`, `webapp/app/api/admin/trials/route.ts`, `webapp/app/api/admin/trials/[entitlementId]/disposition/route.ts`, `webapp/app/[locale]/admin/trials/page.tsx`, `webapp/app/_components/trials/trial-request-form.tsx`, role dashboards, `webapp/tests/trial-*.test.ts` |
| Admin student management and conversion candidates | `webapp/app/[locale]/admin/students/`, `webapp/app/[locale]/admin/profiles-panel.tsx`, `webapp/app/api/admin/profiles/`, `webapp/app/api/invoices/`, `webapp/lib/provisioning.ts` |
| Dashboards and query helpers | `webapp/lib/dashboard/admin-overview.ts`, `webapp/lib/dashboard/teacher-overview.ts`, `webapp/lib/dashboard/student-overview.ts`, `webapp/lib/dashboard/calendar-range.ts` |
| Session/audit/notification history | `webapp/app/[locale]/admin/sessions/[id]/page.tsx`, `webapp/lib/sessions/click-timeline.ts`, `webapp/lib/notifications/`, `webapp/prisma/schema.prisma` (`SessionLinkAudit`, `NotificationJob`) |
| Shared UI and design | `webapp/app/_components/dashboard-shell.tsx`, `webapp/app/_components/ui/`, `webapp/app/globals.css`, `docs/stitch_zarabicschool_edtech_management_platform/academic_precision/DESIGN.md` |
| Localization | `webapp/messages/ar.json`, `webapp/messages/en.json`, `webapp/i18n/` |
| Authorization and validation | `webapp/lib/dal.ts`, `webapp/lib/validation/`, `webapp/lib/request.ts` |
| Background operations | `webapp/lib/worker/`, `webapp/scripts/worker.ts`, `webapp/lib/messaging/` |
| Current test surface | `webapp/tests/`, `webapp/e2e/`, `webapp/package.json`; focused tests for the recent overtime-removal and Zoom-alert changes were not found |
| Recovered patches | `docs/remove-session-overtime.patch`, `docs/supervisor-zoom-alerts.patch` (untracked at the baseline; preserve) |

Search the current source before adding a helper or component; this map is intentionally selective.
