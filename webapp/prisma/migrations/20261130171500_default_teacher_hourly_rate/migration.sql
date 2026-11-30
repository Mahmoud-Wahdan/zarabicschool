-- Add effective-dated academy defaults and explicit per-teacher policy history.
-- Existing rates and posted payroll amounts remain unchanged.

CREATE TYPE "TeacherRatePolicyType" AS ENUM ('CUSTOM', 'ACADEMY_DEFAULT');
CREATE TYPE "TeacherRateSource" AS ENUM ('TEACHER_CUSTOM', 'ACADEMY_DEFAULT');

-- PostgreSQL requires unique target keys for the tenant-scoped foreign keys below.
CREATE UNIQUE INDEX "users_academy_id_id_key" ON "users" ("academy_id", "id");
CREATE UNIQUE INDEX "teachers_academy_id_id_key" ON "teachers" ("academy_id", "id");
CREATE UNIQUE INDEX "teacher_rates_academy_id_teacher_key"
  ON "teacher_rates" ("academy_id", "id", "teacher_id");

CREATE TABLE "academy_teacher_rates" (
  "id" UUID NOT NULL,
  "academy_id" UUID NOT NULL,
  "hourly_rate_minor" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "academy_teacher_rates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "academy_teacher_rates_amount_check" CHECK ("hourly_rate_minor" > 0),
  CONSTRAINT "academy_teacher_rates_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "academy_teacher_rates_academy_fkey"
    FOREIGN KEY ("academy_id") REFERENCES "academies" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "academy_teacher_rates_creator_fkey"
    FOREIGN KEY ("academy_id", "created_by") REFERENCES "users" ("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "academy_teacher_rates_academy_effective_from_key"
  ON "academy_teacher_rates" ("academy_id", "effective_from");
CREATE UNIQUE INDEX "academy_teacher_rates_academy_id_key"
  ON "academy_teacher_rates" ("academy_id", "id");
CREATE INDEX "academy_teacher_rates_academy_effective_idx"
  ON "academy_teacher_rates" ("academy_id", "effective_from");

CREATE TABLE "teacher_rate_policy_events" (
  "id" UUID NOT NULL,
  "academy_id" UUID NOT NULL,
  "teacher_id" UUID NOT NULL,
  "effective_from" TIMESTAMPTZ(6) NOT NULL,
  "policy_type" "TeacherRatePolicyType" NOT NULL,
  "teacher_rate_id" UUID,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "teacher_rate_policy_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "teacher_rate_policy_events_rate_reference_check" CHECK (
    ("policy_type" = 'CUSTOM' AND "teacher_rate_id" IS NOT NULL)
    OR ("policy_type" = 'ACADEMY_DEFAULT' AND "teacher_rate_id" IS NULL)
  ),
  CONSTRAINT "teacher_rate_policy_events_academy_fkey"
    FOREIGN KEY ("academy_id") REFERENCES "academies" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_rate_policy_events_teacher_fkey"
    FOREIGN KEY ("academy_id", "teacher_id") REFERENCES "teachers" ("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_rate_policy_events_rate_fkey"
    FOREIGN KEY ("academy_id", "teacher_rate_id", "teacher_id")
    REFERENCES "teacher_rates" ("academy_id", "id", "teacher_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "teacher_rate_policy_events_creator_fkey"
    FOREIGN KEY ("academy_id", "created_by") REFERENCES "users" ("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "teacher_rate_policy_events_teacher_effective_from_key"
  ON "teacher_rate_policy_events" ("teacher_id", "effective_from");
CREATE INDEX "teacher_rate_policy_events_academy_teacher_effective_idx"
  ON "teacher_rate_policy_events" ("academy_id", "teacher_id", "effective_from");

-- Existing TeacherRate rows are the historical custom policy. Preserve each row
-- and its creator/effective timestamp; this only adds the event used by resolution.
INSERT INTO "teacher_rate_policy_events" (
  "id", "academy_id", "teacher_id", "effective_from", "policy_type",
  "teacher_rate_id", "created_by", "created_at"
)
SELECT
  gen_random_uuid(), "academy_id", "teacher_id", "effective_from", 'CUSTOM',
  "id", "created_by", "created_at"
FROM "teacher_rates";

CREATE TRIGGER "academy_teacher_rates_append_only"
BEFORE UPDATE OR DELETE ON "academy_teacher_rates"
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();
CREATE TRIGGER "teacher_rate_policy_events_append_only"
BEFORE UPDATE OR DELETE ON "teacher_rate_policy_events"
FOR EACH ROW EXECUTE FUNCTION prevent_ledger_mutation();

ALTER TABLE "payroll_ledger"
  ADD COLUMN "rate_source" "TeacherRateSource" NOT NULL DEFAULT 'TEACHER_CUSTOM',
  ADD COLUMN "academy_default_teacher_rate_id" UUID;

ALTER TABLE "payroll_ledger"
  DROP CONSTRAINT "payroll_ledger_credit_traceability_check",
  ADD CONSTRAINT "payroll_ledger_credit_traceability_check" CHECK (
    "entry_type" <> 'SESSION_CREDIT'
    OR (
      "session_id" IS NOT NULL
      AND "report_id" IS NOT NULL
      AND (
        ("rate_source" = 'TEACHER_CUSTOM'
          AND "teacher_rate_id" IS NOT NULL
          AND "academy_default_teacher_rate_id" IS NULL)
        OR
        ("rate_source" = 'ACADEMY_DEFAULT'
          AND "teacher_rate_id" IS NULL
          AND "academy_default_teacher_rate_id" IS NOT NULL)
      )
    )
  ),
  ADD CONSTRAINT "payroll_ledger_academy_default_teacher_rate_fkey"
    FOREIGN KEY ("academy_id", "academy_default_teacher_rate_id")
    REFERENCES "academy_teacher_rates" ("academy_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
