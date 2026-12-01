-- Additive Free Trial workflow migration.
-- This migration creates new tables and indexes only. It does not backfill,
-- rewrite, merge, or delete existing user/application/session data.

CREATE TYPE "TrialEntitlementSource" AS ENUM ('AUTOMATIC_NEW_STUDENT', 'ADMIN_AUTHORIZED');
CREATE TYPE "TrialEntitlementStatus" AS ENUM ('AVAILABLE', 'SCHEDULED', 'REVIEW_REQUIRED', 'COMPLETED', 'CLOSED');
CREATE TYPE "TrialBookingRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'CANCELLED');
CREATE TYPE "TrialSessionStatus" AS ENUM ('SCHEDULED', 'CANCELLED', 'REVIEW_REQUIRED', 'COMPLETED');
CREATE TYPE "TrialEventType" AS ENUM (
  'ENTITLEMENT_GRANTED',
  'BOOKING_REQUESTED',
  'BOOKING_APPROVED',
  'BOOKING_DECLINED',
  'SESSION_SCHEDULED',
  'SESSION_RESCHEDULED',
  'SESSION_CANCELLED',
  'REPORT_APPROVED',
  'NO_SHOW_CLOSED',
  'ADDITIONAL_OPPORTUNITY_GRANTED',
  'CONVERSION_CONFIRMED'
);
CREATE TYPE "ApplicationIdentityReviewStatus" AS ENUM (
  'NOT_REQUIRED',
  'REVIEW_REQUIRED',
  'VERIFIED_NO_LINK',
  'VERIFIED_LINKED'
);

ALTER TABLE "applications"
  ADD COLUMN "identity_review_status" "ApplicationIdentityReviewStatus" NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN "identity_review_reason" TEXT,
  ADD COLUMN "identity_reviewed_by" UUID,
  ADD COLUMN "identity_reviewed_at" TIMESTAMPTZ(6),
  ADD COLUMN "identity_resolved_user_id" UUID,
  ADD COLUMN "trial_requested_at" TIMESTAMPTZ(6),
  ADD COLUMN "trial_preferred_time" TEXT;

ALTER TABLE "applications"
  ADD CONSTRAINT "applications_identity_reviewed_by_fkey"
  FOREIGN KEY ("identity_reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "trial_entitlements" (
  "id" UUID NOT NULL,
  "academy_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "source" "TrialEntitlementSource" NOT NULL,
  "status" "TrialEntitlementStatus" NOT NULL DEFAULT 'AVAILABLE',
  "grant_reason" TEXT,
  "granted_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trial_entitlements_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trial_entitlements_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_entitlements_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_entitlements_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "trial_entitlements_automatic_student_key"
  ON "trial_entitlements" ("student_id")
  WHERE "source" = 'AUTOMATIC_NEW_STUDENT';
CREATE INDEX "trial_entitlements_academy_status_created_idx"
  ON "trial_entitlements" ("academy_id", "status", "created_at");
CREATE INDEX "trial_entitlements_student_created_idx"
  ON "trial_entitlements" ("student_id", "created_at");

CREATE TABLE "trial_booking_requests" (
  "id" UUID NOT NULL,
  "entitlement_id" UUID NOT NULL,
  "requested_by" UUID NOT NULL,
  "preferred_start_at" TIMESTAMPTZ(6) NOT NULL,
  "timezone" TEXT NOT NULL,
  "status" "TrialBookingRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewed_by" UUID,
  "decision_reason" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "trial_booking_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trial_booking_requests_entitlement_id_fkey" FOREIGN KEY ("entitlement_id") REFERENCES "trial_entitlements"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_booking_requests_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_booking_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "trial_booking_requests_one_pending_key"
  ON "trial_booking_requests" ("entitlement_id")
  WHERE "status" = 'PENDING';
CREATE INDEX "trial_booking_requests_entitlement_status_created_idx"
  ON "trial_booking_requests" ("entitlement_id", "status", "created_at");

CREATE TABLE "trial_sessions" (
  "id" UUID NOT NULL,
  "entitlement_id" UUID NOT NULL,
  "session_student_id" UUID NOT NULL,
  "status" "TrialSessionStatus" NOT NULL DEFAULT 'SCHEDULED',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cancelled_at" TIMESTAMPTZ(6),
  "completed_at" TIMESTAMPTZ(6),
  CONSTRAINT "trial_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trial_sessions_entitlement_id_fkey" FOREIGN KEY ("entitlement_id") REFERENCES "trial_entitlements"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_sessions_session_student_id_fkey" FOREIGN KEY ("session_student_id") REFERENCES "session_students"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "trial_sessions_session_student_key"
  ON "trial_sessions" ("session_student_id");
CREATE UNIQUE INDEX "trial_sessions_one_scheduled_key"
  ON "trial_sessions" ("entitlement_id")
  WHERE "status" = 'SCHEDULED';
CREATE INDEX "trial_sessions_entitlement_status_created_idx"
  ON "trial_sessions" ("entitlement_id", "status", "created_at");

CREATE TABLE "trial_events" (
  "id" UUID NOT NULL,
  "entitlement_id" UUID NOT NULL,
  "actor_user_id" UUID,
  "event_type" "TrialEventType" NOT NULL,
  "booking_request_id" UUID,
  "trial_session_id" UUID,
  "invoice_id" UUID,
  "reason" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trial_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trial_events_entitlement_id_fkey" FOREIGN KEY ("entitlement_id") REFERENCES "trial_entitlements"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_events_booking_request_id_fkey" FOREIGN KEY ("booking_request_id") REFERENCES "trial_booking_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_events_trial_session_id_fkey" FOREIGN KEY ("trial_session_id") REFERENCES "trial_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_events_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "trial_events_entitlement_created_idx"
  ON "trial_events" ("entitlement_id", "created_at");
CREATE INDEX "trial_events_actor_created_idx"
  ON "trial_events" ("actor_user_id", "created_at");

CREATE TABLE "trial_conversions" (
  "id" UUID NOT NULL,
  "academy_id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "invoice_id" UUID NOT NULL,
  "confirmed_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trial_conversions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trial_conversions_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_conversions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "trial_conversions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "trial_conversions_student_key" ON "trial_conversions" ("student_id");
CREATE UNIQUE INDEX "trial_conversions_invoice_key" ON "trial_conversions" ("invoice_id");
CREATE INDEX "trial_conversions_academy_confirmed_idx"
  ON "trial_conversions" ("academy_id", "confirmed_at");
