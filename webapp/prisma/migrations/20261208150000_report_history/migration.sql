-- Batch 5 B5-07 / B5-21 (owner Q6, Q14). Additive only: reopening columns on reports and two append-only
-- history tables for session and monthly reports. No existing row is changed.

ALTER TABLE "reports"
  ADD COLUMN "reopened_at" TIMESTAMPTZ(6),
  ADD COLUMN "reopened_by_id" UUID,
  ADD COLUMN "reopen_reason" TEXT,
  ADD COLUMN "reopen_deadline" TIMESTAMPTZ(6);
ALTER TABLE "reports" ADD CONSTRAINT "reports_reopened_by_id_fkey" FOREIGN KEY ("reopened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- One row per submitted content version (never per keystroke; no autosave, Q14).
CREATE TABLE "report_versions" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "report_id" UUID,
    "monthly_report_id" UUID,
    "version" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "author_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_versions_one_target_check" CHECK (("report_id" IS NULL) <> ("monthly_report_id" IS NULL)),
    CONSTRAINT "report_versions_version_check" CHECK ("version" >= 1)
);
CREATE UNIQUE INDEX "report_versions_report_version_key" ON "report_versions" ("report_id", "version") WHERE "report_id" IS NOT NULL;
CREATE UNIQUE INDEX "report_versions_monthly_version_key" ON "report_versions" ("monthly_report_id", "version") WHERE "monthly_report_id" IS NOT NULL;
CREATE INDEX "report_versions_academy_id_created_at_idx" ON "report_versions" ("academy_id", "created_at");

-- Lifecycle events: submit, resubmit, reject, approve, reopen, re-approve, close reopening.
CREATE TABLE "report_events" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "report_id" UUID,
    "monthly_report_id" UUID,
    "event_type" VARCHAR(32) NOT NULL,
    "actor_user_id" UUID,
    "actor_role" VARCHAR(16),
    "reason" TEXT,
    "version" INTEGER,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "report_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_events_one_target_check" CHECK (("report_id" IS NULL) <> ("monthly_report_id" IS NULL))
);
CREATE INDEX "report_events_report_id_created_at_idx" ON "report_events" ("report_id", "created_at");
CREATE INDEX "report_events_monthly_report_id_created_at_idx" ON "report_events" ("monthly_report_id", "created_at");
CREATE INDEX "report_events_academy_id_created_at_idx" ON "report_events" ("academy_id", "created_at");

ALTER TABLE "report_versions"
  ADD CONSTRAINT "report_versions_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_versions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_versions_monthly_report_id_fkey" FOREIGN KEY ("monthly_report_id") REFERENCES "monthly_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_versions_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "report_events"
  ADD CONSTRAINT "report_events_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_events_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_events_monthly_report_id_fkey" FOREIGN KEY ("monthly_report_id") REFERENCES "monthly_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "report_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- History is append-only: a correction is a new version or event, never an edit (Q4, Q14).
CREATE FUNCTION report_history_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Append-only report history rows cannot be changed';
END;
$$;
CREATE TRIGGER report_versions_append_only BEFORE UPDATE OR DELETE ON "report_versions" FOR EACH ROW EXECUTE FUNCTION report_history_prevent_mutation();
CREATE TRIGGER report_versions_no_truncate BEFORE TRUNCATE ON "report_versions" FOR EACH STATEMENT EXECUTE FUNCTION report_history_prevent_mutation();
CREATE TRIGGER report_events_append_only BEFORE UPDATE OR DELETE ON "report_events" FOR EACH ROW EXECUTE FUNCTION report_history_prevent_mutation();
CREATE TRIGGER report_events_no_truncate BEFORE TRUNCATE ON "report_events" FOR EACH STATEMENT EXECUTE FUNCTION report_history_prevent_mutation();
