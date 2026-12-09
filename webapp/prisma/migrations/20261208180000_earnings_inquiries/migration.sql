-- Batch 5 B5-23 (owner Q15): teacher earnings inquiries. Teacher and Admin only; an inquiry never changes
-- earnings or triggers settlement. Additive only. Messages are append-only history.

CREATE TABLE "earnings_inquiries" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "payroll_ledger_id" UUID NOT NULL,
    "status" VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),
    "closed_by_id" UUID,
    CONSTRAINT "earnings_inquiries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "earnings_inquiries_status_check" CHECK ("status" IN ('OPEN', 'ANSWERED', 'CLOSED')),
    CONSTRAINT "earnings_inquiries_closed_check" CHECK ("status" <> 'CLOSED' OR ("closed_at" IS NOT NULL AND "closed_by_id" IS NOT NULL))
);
CREATE INDEX "earnings_inquiries_academy_id_status_updated_at_idx" ON "earnings_inquiries" ("academy_id", "status", "updated_at");
CREATE INDEX "earnings_inquiries_teacher_id_created_at_idx" ON "earnings_inquiries" ("teacher_id", "created_at");
-- One open (not closed) inquiry per earnings entry.
CREATE UNIQUE INDEX "earnings_inquiries_one_open_per_entry_key" ON "earnings_inquiries" ("payroll_ledger_id") WHERE "status" <> 'CLOSED';

CREATE TABLE "earnings_inquiry_events" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "inquiry_id" UUID NOT NULL,
    "event_type" VARCHAR(16) NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "actor_role" VARCHAR(16) NOT NULL,
    "message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "earnings_inquiry_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "earnings_inquiry_events_type_check" CHECK ("event_type" IN ('OPENED', 'TEACHER_REPLY', 'RESPONDED', 'CLOSED')),
    CONSTRAINT "earnings_inquiry_events_role_check" CHECK ("actor_role" IN ('TEACHER', 'ADMIN'))
);
CREATE INDEX "earnings_inquiry_events_inquiry_id_created_at_idx" ON "earnings_inquiry_events" ("inquiry_id", "created_at");

ALTER TABLE "earnings_inquiries"
  ADD CONSTRAINT "earnings_inquiries_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "earnings_inquiries_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "earnings_inquiries_payroll_ledger_id_fkey" FOREIGN KEY ("payroll_ledger_id") REFERENCES "payroll_ledger"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "earnings_inquiries_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "earnings_inquiry_events"
  ADD CONSTRAINT "earnings_inquiry_events_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "earnings_inquiry_events_inquiry_id_fkey" FOREIGN KEY ("inquiry_id") REFERENCES "earnings_inquiries"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "earnings_inquiry_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION earnings_inquiry_events_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Append-only inquiry history rows cannot be changed';
END;
$$;
CREATE TRIGGER earnings_inquiry_events_append_only BEFORE UPDATE OR DELETE ON "earnings_inquiry_events" FOR EACH ROW EXECUTE FUNCTION earnings_inquiry_events_prevent_mutation();
CREATE TRIGGER earnings_inquiry_events_no_truncate BEFORE TRUNCATE ON "earnings_inquiry_events" FOR EACH STATEMENT EXECUTE FUNCTION earnings_inquiry_events_prevent_mutation();
