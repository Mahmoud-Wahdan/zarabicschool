-- Batch 5 B5-03/B5-04/B5-06/B5-07 (owner directive 2026-12-08 evening, DECISIONS A1–A12).
-- Additive only: three new enum types, two nullable session columns and one new table.
-- No existing row, column, constraint or migration is changed.

CREATE TYPE "TeacherAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT');
CREATE TYPE "MissedSource" AS ENUM ('REQUEST', 'TEACHER_ABSENT', 'AUTO');
CREATE TYPE "ReportReopeningStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- Teacher attendance (A3) and why a session is MISSED (A3, A4/Q3). NULL = not recorded / missed before this column.
ALTER TABLE "sessions"
  ADD COLUMN "teacher_attendance" "TeacherAttendanceStatus",
  ADD COLUMN "missed_source" "MissedSource";

-- Report reopening requests (A8, Q6): an expired first submission has no report row yet.
CREATE TABLE "session_report_reopenings" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "ReportReopeningStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by_id" UUID,
    "decided_by_role" VARCHAR(16),
    "decision_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "deadline" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_report_reopenings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "session_report_reopenings_reason_check" CHECK (length(btrim("reason")) >= 2),
    -- A decision always names who decided and when; an approval always carries its new deadline.
    CONSTRAINT "session_report_reopenings_decision_check" CHECK (
      "status" = 'PENDING'
      OR ("decided_by_id" IS NOT NULL AND "decided_by_role" IS NOT NULL AND "decided_at" IS NOT NULL)
    ),
    CONSTRAINT "session_report_reopenings_deadline_check" CHECK ("status" <> 'APPROVED' OR "deadline" IS NOT NULL)
);

CREATE INDEX "session_report_reopenings_session_id_student_id_created_at_idx"
  ON "session_report_reopenings" ("session_id", "student_id", "created_at");
CREATE INDEX "session_report_reopenings_academy_id_status_created_at_idx"
  ON "session_report_reopenings" ("academy_id", "status", "created_at");
-- At most one open request per (session, student): a retry or double click cannot queue a second one.
CREATE UNIQUE INDEX "session_report_reopenings_one_pending_key"
  ON "session_report_reopenings" ("session_id", "student_id")
  WHERE "status" = 'PENDING';

ALTER TABLE "session_report_reopenings"
  ADD CONSTRAINT "session_report_reopenings_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "session_report_reopenings_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "session_report_reopenings_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "session_report_reopenings_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "session_report_reopenings_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "session_report_reopenings_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
