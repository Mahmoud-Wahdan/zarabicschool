-- Batch 5 B5-02 (owner Q5, 2026-12-08): reschedule window anchor.
-- Additive only: one nullable column. No existing row is touched; NULL means the session was never moved
-- under this rule, so its current start is its original (no original date is invented for older sessions).

ALTER TABLE "sessions" ADD COLUMN "original_scheduled_start" TIMESTAMPTZ(6);
