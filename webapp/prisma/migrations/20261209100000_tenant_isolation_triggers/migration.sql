-- Batch 5 tenant isolation (owner final directive 2026-12-09 §9): database-level same-academy enforcement.
-- Additive only: one trigger function and one BEFORE INSERT/UPDATE trigger per tenant table. No existing row,
-- column, constraint or migration is changed, and existing rows are not rewritten or re-validated (run
-- docs/specs/tenant-isolation-audit.sql, read-only, to check existing data before or after deploying).
--
-- Rule: every reference from a tenant row to another tenant row (a row with academy_id) must point into the
-- same academy. For the few join tables without their own academy_id (session_students, trial_* tables), all
-- referenced parents must belong to one academy. A NULL reference is skipped, and a missing parent is left to
-- the foreign key. Violations raise check_violation (SQLSTATE 23514) and roll the statement back.
-- Tables already covered elsewhere: session_events (own trigger); teacher rate tables and default-rate payroll
-- references use composite (academy_id, id) foreign keys.

CREATE FUNCTION enforce_same_academy()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  row_data jsonb := to_jsonb(NEW);
  expected uuid := (row_data ->> 'academy_id')::uuid;
  ref text;
  parent_academy uuid;
  i integer;
BEGIN
  FOR i IN 0 .. TG_NARGS / 2 - 1 LOOP
    ref := row_data ->> TG_ARGV[i * 2];
    CONTINUE WHEN ref IS NULL;
    EXECUTE format('SELECT academy_id FROM public.%I WHERE id = $1', TG_ARGV[i * 2 + 1])
      INTO parent_academy
      USING ref::uuid;
    CONTINUE WHEN parent_academy IS NULL;
    IF expected IS NULL THEN
      expected := parent_academy;
    ELSIF parent_academy <> expected THEN
      RAISE EXCEPTION 'Cross-tenant reference refused: %.% points to a % row of another academy',
        TG_TABLE_NAME, TG_ARGV[i * 2], TG_ARGV[i * 2 + 1]
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "admin_messages_same_academy" BEFORE INSERT OR UPDATE OF created_by_user_id, recipient_user_id, academy_id ON "admin_messages"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by_user_id', 'users', 'recipient_user_id', 'users');

CREATE TRIGGER "announcements_same_academy" BEFORE INSERT OR UPDATE OF created_by_id, academy_id ON "announcements"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by_id', 'users');

CREATE TRIGGER "application_created_records_same_academy" BEFORE INSERT OR UPDATE OF application_id, user_id, academy_id ON "application_created_records"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('application_id', 'applications', 'user_id', 'users');

CREATE TRIGGER "applications_same_academy" BEFORE INSERT OR UPDATE OF approved_by, approved_user_id, identity_reviewed_by, recommended_by_id, reviewed_by, academy_id ON "applications"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('approved_by', 'users', 'approved_user_id', 'users', 'identity_reviewed_by', 'users', 'recommended_by_id', 'users', 'reviewed_by', 'users');

CREATE TRIGGER "attendance_resolutions_same_academy" BEFORE INSERT OR UPDATE OF resolved_by, session_id, student_id, subscription_ledger_id, academy_id ON "attendance_resolutions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('resolved_by', 'users', 'session_id', 'sessions', 'student_id', 'students', 'subscription_ledger_id', 'subscription_ledger');

CREATE TRIGGER "billing_subscriptions_same_academy" BEFORE INSERT OR UPDATE OF payer_user_id, plan_id, student_id, academy_id ON "billing_subscriptions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('payer_user_id', 'users', 'plan_id', 'billing_plans', 'student_id', 'students');

CREATE TRIGGER "complaints_same_academy" BEFORE INSERT OR UPDATE OF concerned_user_id, filed_by_id, handled_by_id, session_id, academy_id ON "complaints"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('concerned_user_id', 'users', 'filed_by_id', 'users', 'handled_by_id', 'users', 'session_id', 'sessions');

CREATE TRIGGER "earnings_inquiries_same_academy" BEFORE INSERT OR UPDATE OF closed_by_id, payroll_ledger_id, teacher_id, academy_id ON "earnings_inquiries"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('closed_by_id', 'users', 'payroll_ledger_id', 'payroll_ledger', 'teacher_id', 'teachers');

CREATE TRIGGER "earnings_inquiry_events_same_academy" BEFORE INSERT OR UPDATE OF actor_user_id, inquiry_id, academy_id ON "earnings_inquiry_events"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('actor_user_id', 'users', 'inquiry_id', 'earnings_inquiries');

CREATE TRIGGER "exchange_rates_same_academy" BEFORE INSERT OR UPDATE OF created_by, academy_id ON "exchange_rates"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users');

CREATE TRIGGER "guardians_same_academy" BEFORE INSERT OR UPDATE OF user_id, academy_id ON "guardians"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('user_id', 'users');

CREATE TRIGGER "invoice_payment_links_same_academy" BEFORE INSERT OR UPDATE OF created_by_id, invoice_id, academy_id ON "invoice_payment_links"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by_id', 'users', 'invoice_id', 'invoices');

CREATE TRIGGER "invoice_refunds_same_academy" BEFORE INSERT OR UPDATE OF created_by, invoice_id, academy_id ON "invoice_refunds"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users', 'invoice_id', 'invoices');

CREATE TRIGGER "invoices_same_academy" BEFORE INSERT OR UPDATE OF billing_subscription_id, student_id, subscription_id, academy_id ON "invoices"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('billing_subscription_id', 'billing_subscriptions', 'student_id', 'students', 'subscription_id', 'subscriptions');

CREATE TRIGGER "monthly_reports_same_academy" BEFORE INSERT OR UPDATE OF student_id, teacher_id, academy_id ON "monthly_reports"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('student_id', 'students', 'teacher_id', 'teachers');

CREATE TRIGGER "notification_jobs_same_academy" BEFORE INSERT OR UPDATE OF recipient_user_id, report_id, session_id, academy_id ON "notification_jobs"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('recipient_user_id', 'users', 'report_id', 'reports', 'session_id', 'sessions');

CREATE TRIGGER "payment_audit_same_academy" BEFORE INSERT OR UPDATE OF actor_id, invoice_id, academy_id ON "payment_audit"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('actor_id', 'users', 'invoice_id', 'invoices');

CREATE TRIGGER "payment_proofs_same_academy" BEFORE INSERT OR UPDATE OF invoice_id, reviewed_by, uploaded_by, academy_id ON "payment_proofs"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('invoice_id', 'invoices', 'reviewed_by', 'users', 'uploaded_by', 'users');

CREATE TRIGGER "payroll_ledger_same_academy" BEFORE INSERT OR UPDATE OF created_by, report_id, session_id, teacher_id, teacher_rate_id, academy_id ON "payroll_ledger"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users', 'report_id', 'reports', 'session_id', 'sessions', 'teacher_id', 'teachers', 'teacher_rate_id', 'teacher_rates');

CREATE TRIGGER "recurrence_series_same_academy" BEFORE INSERT OR UPDATE OF created_by, subject_id, teacher_id, academy_id ON "recurrence_series"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users', 'subject_id', 'subjects', 'teacher_id', 'teachers');

CREATE TRIGGER "refund_requests_same_academy" BEFORE INSERT OR UPDATE OF decided_by, invoice_id, invoice_refund_id, requested_by, academy_id ON "refund_requests"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('decided_by', 'users', 'invoice_id', 'invoices', 'invoice_refund_id', 'invoice_refunds', 'requested_by', 'users');

CREATE TRIGGER "report_attachments_same_academy" BEFORE INSERT OR UPDATE OF report_id, academy_id ON "report_attachments"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('report_id', 'reports');

CREATE TRIGGER "report_events_same_academy" BEFORE INSERT OR UPDATE OF actor_user_id, monthly_report_id, report_id, academy_id ON "report_events"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('actor_user_id', 'users', 'monthly_report_id', 'monthly_reports', 'report_id', 'reports');

CREATE TRIGGER "report_versions_same_academy" BEFORE INSERT OR UPDATE OF author_user_id, monthly_report_id, report_id, academy_id ON "report_versions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('author_user_id', 'users', 'monthly_report_id', 'monthly_reports', 'report_id', 'reports');

CREATE TRIGGER "reports_same_academy" BEFORE INSERT OR UPDATE OF approved_by, extra_time_reviewed_by, rejected_by, reopened_by_id, session_id, student_id, teacher_id, academy_id ON "reports"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('approved_by', 'users', 'extra_time_reviewed_by', 'users', 'rejected_by', 'users', 'reopened_by_id', 'users', 'session_id', 'sessions', 'student_id', 'students', 'teacher_id', 'teachers');

CREATE TRIGGER "session_change_requests_same_academy" BEFORE INSERT OR UPDATE OF reviewed_by, session_id, teacher_id, academy_id ON "session_change_requests"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('reviewed_by', 'users', 'session_id', 'sessions', 'teacher_id', 'teachers');

CREATE TRIGGER "session_evaluations_same_academy" BEFORE INSERT OR UPDATE OF author_user_id, session_id, student_id, academy_id ON "session_evaluations"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('author_user_id', 'users', 'session_id', 'sessions', 'student_id', 'students');

CREATE TRIGGER "session_join_clicks_same_academy" BEFORE INSERT OR UPDATE OF session_id, user_id, academy_id ON "session_join_clicks"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('session_id', 'sessions', 'user_id', 'users');

CREATE TRIGGER "session_link_audits_same_academy" BEFORE INSERT OR UPDATE OF changed_by_id, series_id, session_id, academy_id ON "session_link_audits"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('changed_by_id', 'users', 'series_id', 'recurrence_series', 'session_id', 'sessions');

CREATE TRIGGER "session_report_reopenings_same_academy" BEFORE INSERT OR UPDATE OF decided_by_id, requested_by_id, session_id, student_id, teacher_id, academy_id ON "session_report_reopenings"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('decided_by_id', 'users', 'requested_by_id', 'users', 'session_id', 'sessions', 'student_id', 'students', 'teacher_id', 'teachers');

CREATE TRIGGER "session_requests_same_academy" BEFORE INSERT OR UPDATE OF replacement_session_id, requested_by, reviewed_by, session_id, academy_id ON "session_requests"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('replacement_session_id', 'sessions', 'requested_by', 'users', 'reviewed_by', 'users', 'session_id', 'sessions');

CREATE TRIGGER "session_reservations_same_academy" BEFORE INSERT OR UPDATE OF session_id, student_id, subscription_id, academy_id ON "session_reservations"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('session_id', 'sessions', 'student_id', 'students', 'subscription_id', 'subscriptions');

CREATE TRIGGER "session_students_same_academy" BEFORE INSERT OR UPDATE OF overridden_by, session_id, student_id ON "session_students"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('overridden_by', 'users', 'session_id', 'sessions', 'student_id', 'students');

CREATE TRIGGER "sessions_same_academy" BEFORE INSERT OR UPDATE OF assignment_overridden_by_id, cancelled_by, created_by, recurrence_group_id, replacement_for_session_id, subject_id, teacher_id, academy_id ON "sessions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('assignment_overridden_by_id', 'users', 'cancelled_by', 'users', 'created_by', 'users', 'recurrence_group_id', 'recurrence_series', 'replacement_for_session_id', 'sessions', 'subject_id', 'subjects', 'teacher_id', 'teachers');

CREATE TRIGGER "student_subjects_same_academy" BEFORE INSERT OR UPDATE OF student_id, subject_id, academy_id ON "student_subjects"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('student_id', 'students', 'subject_id', 'subjects');

CREATE TRIGGER "student_teacher_assignments_same_academy" BEFORE INSERT OR UPDATE OF created_by, student_id, subject_id, teacher_id, academy_id ON "student_teacher_assignments"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users', 'student_id', 'students', 'subject_id', 'subjects', 'teacher_id', 'teachers');

CREATE TRIGGER "students_same_academy" BEFORE INSERT OR UPDATE OF guardian_id, user_id, academy_id ON "students"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('guardian_id', 'guardians', 'user_id', 'users');

CREATE TRIGGER "subscription_ledger_same_academy" BEFORE INSERT OR UPDATE OF invoice_id, report_id, session_id, subscription_id, academy_id ON "subscription_ledger"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('invoice_id', 'invoices', 'report_id', 'reports', 'session_id', 'sessions', 'subscription_id', 'subscriptions');

CREATE TRIGGER "subscriptions_same_academy" BEFORE INSERT OR UPDATE OF student_id, academy_id ON "subscriptions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('student_id', 'students');

CREATE TRIGGER "teacher_flags_same_academy" BEFORE INSERT OR UPDATE OF session_id, teacher_id, academy_id ON "teacher_flags"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('session_id', 'sessions', 'teacher_id', 'teachers');

CREATE TRIGGER "teacher_rates_same_academy" BEFORE INSERT OR UPDATE OF created_by, teacher_id, academy_id ON "teacher_rates"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('created_by', 'users', 'teacher_id', 'teachers');

CREATE TRIGGER "teacher_subjects_same_academy" BEFORE INSERT OR UPDATE OF subject_id, teacher_id, academy_id ON "teacher_subjects"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('subject_id', 'subjects', 'teacher_id', 'teachers');

CREATE TRIGGER "teachers_same_academy" BEFORE INSERT OR UPDATE OF approved_by, user_id, academy_id ON "teachers"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('approved_by', 'users', 'user_id', 'users');

CREATE TRIGGER "trial_booking_requests_same_academy" BEFORE INSERT OR UPDATE OF entitlement_id, requested_by, reviewed_by ON "trial_booking_requests"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('entitlement_id', 'trial_entitlements', 'requested_by', 'users', 'reviewed_by', 'users');

CREATE TRIGGER "trial_conversions_same_academy" BEFORE INSERT OR UPDATE OF invoice_id, student_id, academy_id ON "trial_conversions"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('invoice_id', 'invoices', 'student_id', 'students');

CREATE TRIGGER "trial_entitlements_same_academy" BEFORE INSERT OR UPDATE OF granted_by, student_id, academy_id ON "trial_entitlements"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('granted_by', 'users', 'student_id', 'students');

CREATE TRIGGER "trial_events_same_academy" BEFORE INSERT OR UPDATE OF actor_user_id, entitlement_id, invoice_id ON "trial_events"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('actor_user_id', 'users', 'entitlement_id', 'trial_entitlements', 'invoice_id', 'invoices');

CREATE TRIGGER "user_security_events_same_academy" BEFORE INSERT OR UPDATE OF actor_user_id, target_user_id, academy_id ON "user_security_events"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('actor_user_id', 'users', 'target_user_id', 'users');

CREATE TRIGGER "users_same_academy" BEFORE INSERT OR UPDATE OF password_set_by_id, academy_id ON "users"
  FOR EACH ROW EXECUTE FUNCTION enforce_same_academy('password_set_by_id', 'users');
