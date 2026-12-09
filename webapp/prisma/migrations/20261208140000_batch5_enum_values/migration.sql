-- Batch 5 (owner E1 and Q6, 2026-12-08). Enum values only, in their own migration: PostgreSQL cannot use a
-- value added by ALTER TYPE inside the same transaction, so no statement here uses them.
ALTER TYPE "ReportStatus" ADD VALUE IF NOT EXISTS 'REOPENED';
ALTER TYPE "TrialEventType" ADD VALUE IF NOT EXISTS 'SESSION_AUTO_MISSED';
-- Batch 5 B5-18 (owner Q13): security events for sign-in, step-up and sensitive financial operations.
ALTER TYPE "UserSecurityAction" ADD VALUE IF NOT EXISTS 'LOGIN_SUCCEEDED';
ALTER TYPE "UserSecurityAction" ADD VALUE IF NOT EXISTS 'LOGIN_FAILED';
ALTER TYPE "UserSecurityAction" ADD VALUE IF NOT EXISTS 'STEP_UP_CONFIRMED';
ALTER TYPE "UserSecurityAction" ADD VALUE IF NOT EXISTS 'STEP_UP_FAILED';
ALTER TYPE "UserSecurityAction" ADD VALUE IF NOT EXISTS 'FINANCIAL_OPERATION';
