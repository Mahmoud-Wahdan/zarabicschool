export type InboxRole = "ADMIN" | "SUPERVISOR" | "TEACHER" | "STUDENT" | "GUARDIAN";

const HOME: Record<InboxRole, string> = { ADMIN: "/admin", SUPERVISOR: "/supervisor", TEACHER: "/teacher", STUDENT: "/student", GUARDIAN: "/guardian" };

/** Where a job of this kind is handled, for this viewer's role (paths without the locale). */
export function jobHref(kind: string, role: InboxRole, sessionId: string | null): string {
  const staff = role === "ADMIN" || role === "SUPERVISOR";
  if (kind === "ACCOUNT_SECURITY_NOTICE") return "/login";
  if (kind === "ADMIN_MESSAGE") return "/notifications";
  if (kind === "DAILY_SCHEDULE") return "/teacher/calendar";
  if (kind === "TEACHER_REPORT_DIGEST") return "/teacher";
  if (kind === "SERIES_PAUSED") return "/admin/schedule";
if (kind.startsWith("TRIAL_")) {
  if (staff) return "/admin/trials";

  if (role === "TEACHER") {
    return "/teacher/sessions";
  }

  return HOME[role];
}  if (kind === "ANNOUNCEMENT") return "/announcements";
  if (kind === "PAYMENT_ANOMALY") return "/admin/payment-audit";
  if (kind.startsWith("RENEWAL_") && kind.endsWith("_ADMIN")) return "/admin/renewals";
  if (kind.startsWith("RENEWAL_")) return role === "STUDENT" ? "/student/invoices" : "/guardian/invoices";
  if (kind === "INVOICE_PAYMENT_LINK" || kind === "LOW_CREDIT") return role === "STUDENT" ? "/student/invoices" : "/guardian/invoices";
  if (kind === "REFUND_REQUEST_RECEIVED") return "/admin/invoices";
  if (kind === "ROSTER_REMOVED") return `${HOME[role]}/sessions`;
  if (kind.startsWith("REFUND_REQUEST_")) return role === "STUDENT" ? "/student/invoices" : "/guardian/invoices";
  if (kind === "TEACHER_PENDING_APPROVAL") return "/admin/teachers";
  if (kind === "SESSION_REQUEST") return role === "SUPERVISOR" ? "/supervisor/session-requests" : "/admin/session-requests";
  if (kind === "TEACHER_LATE_START_ADMIN" && sessionId) return `/admin/sessions/${sessionId}`;
  if (kind === "BALANCE_NEGATIVE") return "/admin/payroll";
  // Batch 5: Admin-only pay items; a staff reopening request opens the session page.
  if (kind === "GROUP_PARTIAL_ATTENDANCE" || kind === "PAYROLL_RECONCILIATION_REQUIRED") return "/admin/payroll";
  if (kind.startsWith("EARNINGS_INQUIRY_")) return role === "TEACHER" ? "/teacher/payroll#inquiries" : "/admin/payroll#inquiries";
  if (kind === "REPORT_REOPEN_REQUESTED" && staff && sessionId) return `/admin/sessions/${sessionId}`;
  if (kind === "OVERTIME_DECISION") return "/teacher/payroll";
  if (kind === "PAYROLL_ADJUSTMENT") return role === "TEACHER" ? "/teacher/payroll" : "/admin/payroll";
  if (kind.startsWith("MONTHLY_REPORT")) return `${HOME[role]}/monthly-reports`;
  if (kind.startsWith("REPORT_")) {
    if (role === "TEACHER") return sessionId ? `/teacher/sessions/${sessionId}/report` : "/teacher/sessions";
    if (role === "STUDENT" && sessionId) return `/student/sessions/${sessionId}/report`;
    return `${HOME[role]}/reports`;
  }
  if (staff && sessionId && /ATTENDANCE|SETTLED/.test(kind)) return `/admin/sessions/${sessionId}`;
  // Batch 5 B5-25 link audit: staff destinations for kinds that used to land on the home page.
  if (staff && /ATTENDANCE|SETTLED/.test(kind)) return "/admin/sessions";
  if (staff && kind === "APPLICATION_NEW") return "/admin/applications";
  if (staff && kind === "COMPLAINT_OPEN") return "/admin/complaints";
  if (staff && kind === "TEACHER_FLAG") return "/admin/teachers";
  if (/SESSION|REPORT|LATE_START|DAILY_SCHEDULE|SERIES/.test(kind)) return staff ? "/admin/sessions" : `${HOME[role]}/sessions`;
  return HOME[role];
}
