-- Batch 5 B5-32 (R65): indexes for the query patterns Batch 5 added or made hot. Additive only; no data change.
-- Plain CREATE INDEX (Prisma runs each migration in one transaction, so CONCURRENTLY is not available): each
-- statement briefly blocks writes to its table while it builds; run during the release's maintenance window.

-- Makeup chain walk and makeup follow-ups (lib/scheduling/makeup.ts) look sessions up by their source session.
CREATE INDEX "sessions_replacement_for_session_id_idx" ON "sessions" ("replacement_for_session_id");
-- Auto-MISSED worker and staff follow-ups scan SCHEDULED sessions whose end has passed, every tick.
CREATE INDEX "sessions_status_scheduled_end_idx" ON "sessions" ("status", "scheduled_end");
-- Reschedule/cancel re-plans and cancels a session's pending jobs; session history lists them.
CREATE INDEX "notification_jobs_session_id_idx" ON "notification_jobs" ("session_id");
-- Teacher requests and session history per session.
CREATE INDEX "session_change_requests_session_id_idx" ON "session_change_requests" ("session_id");
-- Student and guardian report lists.
CREATE INDEX "reports_student_id_idx" ON "reports" ("student_id");
-- Held (RESERVED) lessons per student: makeup entitlements, low-credit count, family dashboards.
CREATE INDEX "session_reservations_student_id_status_idx" ON "session_reservations" ("student_id", "status");
-- The teacher's reports reopened for correction.
CREATE INDEX "session_report_reopenings_teacher_id_status_idx" ON "session_report_reopenings" ("teacher_id", "status");
