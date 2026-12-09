-- Batch 5 B5-15 (owner Q11): a Supervisor's (or Admin's) recommendation on a Teacher application. Additive only;
-- the hiring decision itself stays with the Admin.
ALTER TABLE "applications"
  ADD COLUMN "recommendation" VARCHAR(16),
  ADD COLUMN "recommendation_note" TEXT,
  ADD COLUMN "recommended_by_id" UUID,
  ADD COLUMN "recommended_at" TIMESTAMPTZ(6);
ALTER TABLE "applications"
  ADD CONSTRAINT "applications_recommendation_check" CHECK ("recommendation" IS NULL OR "recommendation" IN ('HIRE', 'DO_NOT_HIRE')),
  ADD CONSTRAINT "applications_recommendation_complete_check" CHECK ("recommendation" IS NULL OR ("recommended_by_id" IS NOT NULL AND "recommended_at" IS NOT NULL)),
  ADD CONSTRAINT "applications_recommended_by_id_fkey" FOREIGN KEY ("recommended_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
