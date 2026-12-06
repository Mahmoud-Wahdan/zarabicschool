-- Data-only migration (owner directive 2026-12-06): the pre-session WhatsApp reminder
-- moves from "when the join window opens" (T−join_window_minutes, default 30) to a fixed
-- T−120 minutes. New reminders get T−120 from lib/notifications/session-jobs.ts; this
-- realigns reminders that are already queued for future sessions.
--
-- Scope and safety:
-- * PENDING SESSION_REMINDER jobs only. SENT, FAILED, CANCELLED and PROCESSING jobs are
--   never touched, so a sent reminder is never replayed. No job is inserted or deleted,
--   so the dedup keys stay unique and nothing is duplicated.
-- * Only jobs that were never attempted (attempts = 0, no last_error). Retried jobs keep
--   their backoff time.
-- * Only SCHEDULED sessions that have not started yet.
-- * A reminder is only moved earlier, never later. If T−120 has already passed, the job
--   becomes due immediately and the worker sends it on its next tick. That matches the
--   behavior for a session booked less than two hours ahead.
-- * No schema change; idempotent (a second run matches no rows).

UPDATE "notification_jobs" AS j
SET "scheduled_for" = s."scheduled_start" - INTERVAL '120 minutes',
    "updated_at" = now()
FROM "sessions" AS s
WHERE j."session_id" = s."id"
  AND j."academy_id" = s."academy_id"
  AND j."kind" = 'SESSION_REMINDER'
  AND j."status" = 'PENDING'
  AND j."attempts" = 0
  AND j."last_error" IS NULL
  AND s."status" = 'SCHEDULED'
  AND s."scheduled_start" > now()
  AND j."scheduled_for" > s."scheduled_start" - INTERVAL '120 minutes';