-- Tenant isolation audit (Batch 5, read-only). Counts existing rows whose references cross academies.
-- Every count must be 0. It changes nothing: run it inside a read-only transaction.
BEGIN TRANSACTION READ ONLY;
SELECT 'admin_messages.created_by_user_id' AS reference, count(*) FROM "admin_messages" c JOIN "users" p ON p.id = c."created_by_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'admin_messages.recipient_user_id' AS reference, count(*) FROM "admin_messages" c JOIN "users" p ON p.id = c."recipient_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'announcements.created_by_id' AS reference, count(*) FROM "announcements" c JOIN "users" p ON p.id = c."created_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'application_created_records.application_id' AS reference, count(*) FROM "application_created_records" c JOIN "applications" p ON p.id = c."application_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'application_created_records.user_id' AS reference, count(*) FROM "application_created_records" c JOIN "users" p ON p.id = c."user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'applications.approved_by' AS reference, count(*) FROM "applications" c JOIN "users" p ON p.id = c."approved_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'applications.approved_user_id' AS reference, count(*) FROM "applications" c JOIN "users" p ON p.id = c."approved_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'applications.identity_reviewed_by' AS reference, count(*) FROM "applications" c JOIN "users" p ON p.id = c."identity_reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'applications.recommended_by_id' AS reference, count(*) FROM "applications" c JOIN "users" p ON p.id = c."recommended_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'applications.reviewed_by' AS reference, count(*) FROM "applications" c JOIN "users" p ON p.id = c."reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'attendance_resolutions.resolved_by' AS reference, count(*) FROM "attendance_resolutions" c JOIN "users" p ON p.id = c."resolved_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'attendance_resolutions.session_id' AS reference, count(*) FROM "attendance_resolutions" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'attendance_resolutions.student_id' AS reference, count(*) FROM "attendance_resolutions" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'attendance_resolutions.subscription_ledger_id' AS reference, count(*) FROM "attendance_resolutions" c JOIN "subscription_ledger" p ON p.id = c."subscription_ledger_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'billing_subscriptions.payer_user_id' AS reference, count(*) FROM "billing_subscriptions" c JOIN "users" p ON p.id = c."payer_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'billing_subscriptions.plan_id' AS reference, count(*) FROM "billing_subscriptions" c JOIN "billing_plans" p ON p.id = c."plan_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'billing_subscriptions.student_id' AS reference, count(*) FROM "billing_subscriptions" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'complaints.concerned_user_id' AS reference, count(*) FROM "complaints" c JOIN "users" p ON p.id = c."concerned_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'complaints.filed_by_id' AS reference, count(*) FROM "complaints" c JOIN "users" p ON p.id = c."filed_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'complaints.handled_by_id' AS reference, count(*) FROM "complaints" c JOIN "users" p ON p.id = c."handled_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'complaints.session_id' AS reference, count(*) FROM "complaints" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'earnings_inquiries.closed_by_id' AS reference, count(*) FROM "earnings_inquiries" c JOIN "users" p ON p.id = c."closed_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'earnings_inquiries.payroll_ledger_id' AS reference, count(*) FROM "earnings_inquiries" c JOIN "payroll_ledger" p ON p.id = c."payroll_ledger_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'earnings_inquiries.teacher_id' AS reference, count(*) FROM "earnings_inquiries" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'earnings_inquiry_events.actor_user_id' AS reference, count(*) FROM "earnings_inquiry_events" c JOIN "users" p ON p.id = c."actor_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'earnings_inquiry_events.inquiry_id' AS reference, count(*) FROM "earnings_inquiry_events" c JOIN "earnings_inquiries" p ON p.id = c."inquiry_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'exchange_rates.created_by' AS reference, count(*) FROM "exchange_rates" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'guardians.user_id' AS reference, count(*) FROM "guardians" c JOIN "users" p ON p.id = c."user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoice_payment_links.created_by_id' AS reference, count(*) FROM "invoice_payment_links" c JOIN "users" p ON p.id = c."created_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoice_payment_links.invoice_id' AS reference, count(*) FROM "invoice_payment_links" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoice_refunds.created_by' AS reference, count(*) FROM "invoice_refunds" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoice_refunds.invoice_id' AS reference, count(*) FROM "invoice_refunds" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoices.billing_subscription_id' AS reference, count(*) FROM "invoices" c JOIN "billing_subscriptions" p ON p.id = c."billing_subscription_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoices.student_id' AS reference, count(*) FROM "invoices" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'invoices.subscription_id' AS reference, count(*) FROM "invoices" c JOIN "subscriptions" p ON p.id = c."subscription_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'monthly_reports.student_id' AS reference, count(*) FROM "monthly_reports" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'monthly_reports.teacher_id' AS reference, count(*) FROM "monthly_reports" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'notification_jobs.recipient_user_id' AS reference, count(*) FROM "notification_jobs" c JOIN "users" p ON p.id = c."recipient_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'notification_jobs.report_id' AS reference, count(*) FROM "notification_jobs" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'notification_jobs.session_id' AS reference, count(*) FROM "notification_jobs" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payment_audit.actor_id' AS reference, count(*) FROM "payment_audit" c JOIN "users" p ON p.id = c."actor_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payment_audit.invoice_id' AS reference, count(*) FROM "payment_audit" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payment_proofs.invoice_id' AS reference, count(*) FROM "payment_proofs" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payment_proofs.reviewed_by' AS reference, count(*) FROM "payment_proofs" c JOIN "users" p ON p.id = c."reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payment_proofs.uploaded_by' AS reference, count(*) FROM "payment_proofs" c JOIN "users" p ON p.id = c."uploaded_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payroll_ledger.created_by' AS reference, count(*) FROM "payroll_ledger" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payroll_ledger.report_id' AS reference, count(*) FROM "payroll_ledger" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payroll_ledger.session_id' AS reference, count(*) FROM "payroll_ledger" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payroll_ledger.teacher_id' AS reference, count(*) FROM "payroll_ledger" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'payroll_ledger.teacher_rate_id' AS reference, count(*) FROM "payroll_ledger" c JOIN "teacher_rates" p ON p.id = c."teacher_rate_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'recurrence_series.created_by' AS reference, count(*) FROM "recurrence_series" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'recurrence_series.subject_id' AS reference, count(*) FROM "recurrence_series" c JOIN "subjects" p ON p.id = c."subject_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'recurrence_series.teacher_id' AS reference, count(*) FROM "recurrence_series" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'refund_requests.decided_by' AS reference, count(*) FROM "refund_requests" c JOIN "users" p ON p.id = c."decided_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'refund_requests.invoice_id' AS reference, count(*) FROM "refund_requests" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'refund_requests.invoice_refund_id' AS reference, count(*) FROM "refund_requests" c JOIN "invoice_refunds" p ON p.id = c."invoice_refund_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'refund_requests.requested_by' AS reference, count(*) FROM "refund_requests" c JOIN "users" p ON p.id = c."requested_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_attachments.report_id' AS reference, count(*) FROM "report_attachments" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_events.actor_user_id' AS reference, count(*) FROM "report_events" c JOIN "users" p ON p.id = c."actor_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_events.monthly_report_id' AS reference, count(*) FROM "report_events" c JOIN "monthly_reports" p ON p.id = c."monthly_report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_events.report_id' AS reference, count(*) FROM "report_events" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_versions.author_user_id' AS reference, count(*) FROM "report_versions" c JOIN "users" p ON p.id = c."author_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_versions.monthly_report_id' AS reference, count(*) FROM "report_versions" c JOIN "monthly_reports" p ON p.id = c."monthly_report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'report_versions.report_id' AS reference, count(*) FROM "report_versions" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.approved_by' AS reference, count(*) FROM "reports" c JOIN "users" p ON p.id = c."approved_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.extra_time_reviewed_by' AS reference, count(*) FROM "reports" c JOIN "users" p ON p.id = c."extra_time_reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.rejected_by' AS reference, count(*) FROM "reports" c JOIN "users" p ON p.id = c."rejected_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.reopened_by_id' AS reference, count(*) FROM "reports" c JOIN "users" p ON p.id = c."reopened_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.session_id' AS reference, count(*) FROM "reports" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.student_id' AS reference, count(*) FROM "reports" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'reports.teacher_id' AS reference, count(*) FROM "reports" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_change_requests.reviewed_by' AS reference, count(*) FROM "session_change_requests" c JOIN "users" p ON p.id = c."reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_change_requests.session_id' AS reference, count(*) FROM "session_change_requests" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_change_requests.teacher_id' AS reference, count(*) FROM "session_change_requests" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_evaluations.author_user_id' AS reference, count(*) FROM "session_evaluations" c JOIN "users" p ON p.id = c."author_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_evaluations.session_id' AS reference, count(*) FROM "session_evaluations" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_evaluations.student_id' AS reference, count(*) FROM "session_evaluations" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_join_clicks.session_id' AS reference, count(*) FROM "session_join_clicks" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_join_clicks.user_id' AS reference, count(*) FROM "session_join_clicks" c JOIN "users" p ON p.id = c."user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_link_audits.changed_by_id' AS reference, count(*) FROM "session_link_audits" c JOIN "users" p ON p.id = c."changed_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_link_audits.series_id' AS reference, count(*) FROM "session_link_audits" c JOIN "recurrence_series" p ON p.id = c."series_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_link_audits.session_id' AS reference, count(*) FROM "session_link_audits" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_report_reopenings.decided_by_id' AS reference, count(*) FROM "session_report_reopenings" c JOIN "users" p ON p.id = c."decided_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_report_reopenings.requested_by_id' AS reference, count(*) FROM "session_report_reopenings" c JOIN "users" p ON p.id = c."requested_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_report_reopenings.session_id' AS reference, count(*) FROM "session_report_reopenings" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_report_reopenings.student_id' AS reference, count(*) FROM "session_report_reopenings" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_report_reopenings.teacher_id' AS reference, count(*) FROM "session_report_reopenings" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_requests.replacement_session_id' AS reference, count(*) FROM "session_requests" c JOIN "sessions" p ON p.id = c."replacement_session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_requests.requested_by' AS reference, count(*) FROM "session_requests" c JOIN "users" p ON p.id = c."requested_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_requests.reviewed_by' AS reference, count(*) FROM "session_requests" c JOIN "users" p ON p.id = c."reviewed_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_requests.session_id' AS reference, count(*) FROM "session_requests" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_reservations.session_id' AS reference, count(*) FROM "session_reservations" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_reservations.student_id' AS reference, count(*) FROM "session_reservations" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_reservations.subscription_id' AS reference, count(*) FROM "session_reservations" c JOIN "subscriptions" p ON p.id = c."subscription_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'session_students.overridden_by/session_id' AS reference, count(*) FROM "session_students" c JOIN "users" a ON a.id = c."overridden_by" JOIN "sessions" b ON b.id = c."session_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'session_students.overridden_by/student_id' AS reference, count(*) FROM "session_students" c JOIN "users" a ON a.id = c."overridden_by" JOIN "students" b ON b.id = c."student_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'session_students.session_id/student_id' AS reference, count(*) FROM "session_students" c JOIN "sessions" a ON a.id = c."session_id" JOIN "students" b ON b.id = c."student_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'sessions.assignment_overridden_by_id' AS reference, count(*) FROM "sessions" c JOIN "users" p ON p.id = c."assignment_overridden_by_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.cancelled_by' AS reference, count(*) FROM "sessions" c JOIN "users" p ON p.id = c."cancelled_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.created_by' AS reference, count(*) FROM "sessions" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.recurrence_group_id' AS reference, count(*) FROM "sessions" c JOIN "recurrence_series" p ON p.id = c."recurrence_group_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.replacement_for_session_id' AS reference, count(*) FROM "sessions" c JOIN "sessions" p ON p.id = c."replacement_for_session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.subject_id' AS reference, count(*) FROM "sessions" c JOIN "subjects" p ON p.id = c."subject_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'sessions.teacher_id' AS reference, count(*) FROM "sessions" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_subjects.student_id' AS reference, count(*) FROM "student_subjects" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_subjects.subject_id' AS reference, count(*) FROM "student_subjects" c JOIN "subjects" p ON p.id = c."subject_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_teacher_assignments.created_by' AS reference, count(*) FROM "student_teacher_assignments" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_teacher_assignments.student_id' AS reference, count(*) FROM "student_teacher_assignments" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_teacher_assignments.subject_id' AS reference, count(*) FROM "student_teacher_assignments" c JOIN "subjects" p ON p.id = c."subject_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'student_teacher_assignments.teacher_id' AS reference, count(*) FROM "student_teacher_assignments" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'students.guardian_id' AS reference, count(*) FROM "students" c JOIN "guardians" p ON p.id = c."guardian_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'students.user_id' AS reference, count(*) FROM "students" c JOIN "users" p ON p.id = c."user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'subscription_ledger.invoice_id' AS reference, count(*) FROM "subscription_ledger" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'subscription_ledger.report_id' AS reference, count(*) FROM "subscription_ledger" c JOIN "reports" p ON p.id = c."report_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'subscription_ledger.session_id' AS reference, count(*) FROM "subscription_ledger" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'subscription_ledger.subscription_id' AS reference, count(*) FROM "subscription_ledger" c JOIN "subscriptions" p ON p.id = c."subscription_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'subscriptions.student_id' AS reference, count(*) FROM "subscriptions" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_flags.session_id' AS reference, count(*) FROM "teacher_flags" c JOIN "sessions" p ON p.id = c."session_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_flags.teacher_id' AS reference, count(*) FROM "teacher_flags" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_rates.created_by' AS reference, count(*) FROM "teacher_rates" c JOIN "users" p ON p.id = c."created_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_rates.teacher_id' AS reference, count(*) FROM "teacher_rates" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_subjects.subject_id' AS reference, count(*) FROM "teacher_subjects" c JOIN "subjects" p ON p.id = c."subject_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teacher_subjects.teacher_id' AS reference, count(*) FROM "teacher_subjects" c JOIN "teachers" p ON p.id = c."teacher_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teachers.approved_by' AS reference, count(*) FROM "teachers" c JOIN "users" p ON p.id = c."approved_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'teachers.user_id' AS reference, count(*) FROM "teachers" c JOIN "users" p ON p.id = c."user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'trial_booking_requests.entitlement_id/requested_by' AS reference, count(*) FROM "trial_booking_requests" c JOIN "trial_entitlements" a ON a.id = c."entitlement_id" JOIN "users" b ON b.id = c."requested_by" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'trial_booking_requests.entitlement_id/reviewed_by' AS reference, count(*) FROM "trial_booking_requests" c JOIN "trial_entitlements" a ON a.id = c."entitlement_id" JOIN "users" b ON b.id = c."reviewed_by" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'trial_booking_requests.requested_by/reviewed_by' AS reference, count(*) FROM "trial_booking_requests" c JOIN "users" a ON a.id = c."requested_by" JOIN "users" b ON b.id = c."reviewed_by" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'trial_conversions.invoice_id' AS reference, count(*) FROM "trial_conversions" c JOIN "invoices" p ON p.id = c."invoice_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'trial_conversions.student_id' AS reference, count(*) FROM "trial_conversions" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'trial_entitlements.granted_by' AS reference, count(*) FROM "trial_entitlements" c JOIN "users" p ON p.id = c."granted_by" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'trial_entitlements.student_id' AS reference, count(*) FROM "trial_entitlements" c JOIN "students" p ON p.id = c."student_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'trial_events.actor_user_id/entitlement_id' AS reference, count(*) FROM "trial_events" c JOIN "users" a ON a.id = c."actor_user_id" JOIN "trial_entitlements" b ON b.id = c."entitlement_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'trial_events.actor_user_id/invoice_id' AS reference, count(*) FROM "trial_events" c JOIN "users" a ON a.id = c."actor_user_id" JOIN "invoices" b ON b.id = c."invoice_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'trial_events.entitlement_id/invoice_id' AS reference, count(*) FROM "trial_events" c JOIN "trial_entitlements" a ON a.id = c."entitlement_id" JOIN "invoices" b ON b.id = c."invoice_id" WHERE a.academy_id <> b.academy_id
UNION ALL
SELECT 'user_security_events.actor_user_id' AS reference, count(*) FROM "user_security_events" c JOIN "users" p ON p.id = c."actor_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'user_security_events.target_user_id' AS reference, count(*) FROM "user_security_events" c JOIN "users" p ON p.id = c."target_user_id" WHERE p.academy_id <> c.academy_id
UNION ALL
SELECT 'users.password_set_by_id' AS reference, count(*) FROM "users" c JOIN "users" p ON p.id = c."password_set_by_id" WHERE p.academy_id <> c.academy_id
ORDER BY 2 DESC, 1;
ROLLBACK;
