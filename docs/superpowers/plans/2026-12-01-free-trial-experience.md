# Free Trial experience implementation plan

Use the [mobile-first phase register](../../specs/phase-free-trial-experience-and-acquisition.md) for sequence and status, the [approved trial design](../specs/2026-11-30-free-trial-design.md) for domain rules and the [acquisition plan](2026-12-02-google-acquisition.md) for the public funnel. Documentation is in English; user-facing copy is Arabic and English.

## Baseline and first slice

The original inventory found trial grant, eligibility, request, staff scheduling, report settlement and payment conversion helpers in webapp/lib/trials. The staff trial panel includes scheduling, editing, cancellation, report review and absence actions. Student/Guardian cards and Teacher session/report surfaces exist. Verify them from normal navigation on the current checkout. Earlier read-only Admin descriptions predate the panel. Source presence and old test counts do not prove acceptance.

Start on a 390px mobile viewport with a Guardian who has two linked children. Select one child, submit a preferred time and reload. As Supervisor confirm a different final time with teacher and duration. Return as Guardian and check the correct child's confirmed class while the sibling's state stays independent. Repeat with a teacher overlap, correct the time in place, then check desktop. Capture both languages, persisted records and actual error codes.

## State transitions and permissions

| Starting point | Actor and operation | Required result |
|---|---|---|
| Public application | Applicant submits; Admin resolves identity conflicts with a reason and approves provisioning | Neutral receipt. Shared phones or emails do not establish identity. No automatic reuse, overwrite, merging, deletion or OTP. An existing Guardian can apply for a new child; verify that relationship before exposing the child. |
| Eligible student without entitlement | Materialize one automatic entitlement on first eligible access/request | AVAILABLE for existing or new students with no previous trial or paid enrollment/lesson. Zero credit alone is insufficient. No bulk migration. |
| AVAILABLE | Student for self or Guardian for a verified child requests a future preferred time and timezone | Booking PENDING; entitlement remains AVAILABLE. Only one active request per student even with multiple entitlements. |
| PENDING | Admin/Supervisor declines with reason | Record DECLINED, preserve opportunity and allow another preferred time. Keep internal notes private. |
| PENDING or direct staff booking | Staff select approved teacher, subject, start/end, timezone and validated manual Zoom link | Atomically persist session, participant and trial occurrence, mark entitlement SCHEDULED and approve the request if present. Resolve an existing request before direct booking. No paid credit reservation. |
| SCHEDULED | Staff reschedule, reassign or cancel | Same entitlement on reschedule. Cancellation retains CANCELLED history and restores AVAILABLE. Prevent cancellation of settled reports. Refresh recipients and reminder jobs. |
| Class ended | Assigned Teacher submits per-student report; reviewer returns it with reason or approves | Draft/returned work stays distinct from submitted evidence. Only approval records explicit attendance and settles the report. Link clicks and elapsed time cannot establish attendance. |
| Approved report | Admin/Supervisor reviews attendance | Attended marks occurrence and entitlement COMPLETED. Student absence marks REVIEW_REQUIRED. Staff can close with reason; only Admin can grant an additional opportunity. Record the original closure and new AVAILABLE entitlement atomically. |
| First subscription payment | Verified gateway webhook or explicit Admin confirmation under the existing manual process | One conversion per student/invoice. Browser return, receipt upload and trial completion never trigger conversion. Trial does not create invoice/subscription. |

Lock/re-read student-scoped active records in a consistent order for concurrent grants, requests, direct schedules and eligibility changes. Existing partial indexes constrain pending/scheduled rows per entitlement. Test two entitlements for one student and payment between page load and submission. Use stable operation identity on retried exceptional grants. Preserve existing unique constraints.

Keep report approval, attendance, trial outcome, ledger and settlement markers atomic. Apply existing compensation rules and approved duration using the rate effective at session start, applicable custom policy or effective academy default. Preserve explicit return-to-default history and minor-unit snapshots. Missing rates roll back with an actionable Admin error and a finance-free Supervisor escalation. One teacher credit per session, including groups. Never debit paid credits for a trial, rewrite payouts or introduce overtime/incentives.

## Mobile role wireframes

| Home screen, top to bottom | Primary action and scope |
|---|---|
| Guardian: child selector → trial state → preferred/confirmed time → next class → homework and credits | Request/book for selected child, initiate new-child intake, join within the authorized window. Check family ownership on every read, write and deep link. Only the authorized payer sees payments. |
| Student: trial state or eligibility reason → next action → teacher/time/duration → homework and remaining credits | Request and join for self. A student with a guardian receives no invoice/price fields or links. |
| Supervisor: nearest class missing a link → booking/change queue → overdue reports → absence reviews → session history | Schedule, edit, cancel, review, close or refer an exception. Exclude financial fields, payment-derived conversions and financial error details from serialized responses and history. |
| Admin: actionable queues → searchable student eligibility/history → scheduling and decisions → delivery failures → financial follow-up | Grant from Student Management, record exception reason, schedule directly, resolve identity, review evidence, follow invoice/renewal/payout links. Display low credits at two or fewer; overdue requires an approved due date and unpaid status. |
| Teacher: next class/timezone → join and approved homework → missing/returned reports → saved drafts → change requests → own earnings | Teacher requests a change; staff decide. Server-side drafts recover on a second device with ownership/version checks. Separate pending estimate, credited earnings and actual payouts. |

Reuse POST /api/trials, POST /api/admin/trials (GRANT, GRANT_ADDITIONAL, SCHEDULE), request schedule/review routes, PATCH /api/sessions/[id], report review and entitlement disposition. Validate role, academy, ownership, origin, inputs and source state on the server. Implement and persist any missing approved escalation before showing its action. Search across pages on the server. Restore focus after dialogs, announce errors, keep entered values and distinguish loading, empty, forbidden and retry states. Show times in the viewer's IANA timezone. Record who changed links without storing the secret link in history.

## Error recovery

The panel historically requested trialManagementUI.requestFailed while the dictionaries contained trial.requestFailed. Exercise the precise namespace on both success and failure branches. Inspect error.code before choosing localized copy. Verify HTTP 409 with an actual conflicting schedule; the historic report alone does not establish its cause.

| Code or response | Recovery shown to the user |
|---|---|
| TEACHER_TIME_CONFLICT | Choose another teacher or time and keep other values. |
| STUDENT_NOT_ASSIGNED_TO_TEACHER_SUBJECT | Choose a valid assignment or enter a reason only where authorized. |
| TEACHER_SUBJECT_NOT_ASSIGNED / TEACHER_PENDING_APPROVAL | Refresh the list of approved teachers for the subject. |
| TRIAL_REQUEST_CONFLICT / TRIAL_REQUEST_NOT_PENDING | Fetch the current request and display its pending or confirmed state. |
| SESSION_HAS_SETTLED_REPORTS | Block cancellation and link authorized Admin to the established correction flow. |
| Invalid time/link or 400 | Focus the invalid field. For 401 restore sign-in; for 403/404 show a privacy-safe unavailable state. |
| Unknown error or interrupted response | Localized fallback, refresh persisted status before retry. Never show raw server exceptions. |

## WhatsApp notification matrix

These bilingual drafts retain the existing wording for language review. Placeholder names in the draft represent localized render values; use shared named parameters in implementation. Format dates in the recipient's timezone. Links lead to authenticated platform views. Family means authorized student/linked guardian for that specific event. Acknowledge public unverified intake on screen. Route staff notifications to the authorized owner; confirm routing before activating a new staff broadcast.

| Committed event | Recipient | Arabic draft | English draft |
|---|---|---|---|
| Request saved | Requester | استلمنا طلب الحصة التجريبية لـ{طفل}. الوقت المقترح {موعد}. سنرسل الموعد بعد التأكيد. | We received the trial request for {learner}. Your preferred time is {when}. We’ll confirm the booking separately. |
| Request ready to schedule | Assigned staff | طلب تجربة جديد بانتظار الجدولة. راجع الوقت المقترح من قائمة الطلبات: {رابط} | A trial request is ready to schedule. Review the preferred time in your queue: {link} |
| Identity review | Admin | طلب تسجيل يحتاج إلى مراجعة الهوية قبل الاعتماد: {رابط} | An application needs identity review before approval: {link} |
| Request declined | Requester | لم نتمكن من تأكيد الوقت المطلوب. يمكنك اختيار وقت آخر من حسابك: {رابط} | We couldn’t confirm the requested time. Choose another time in your account: {link} |
| Booking confirmed | Family | تأكدت الحصة التجريبية لـ{طفل} يوم {موعد} ومدتها {دقائق} دقيقة. تفاصيل المعلم والدخول: {رابط} | The trial for {learner} is confirmed for {when}, for {minutes} minutes. See your teacher and joining details: {link} |
| Class assigned | Assigned teacher | لديك حصة تجريبية في {المادة} يوم {موعد} لمدة {دقائق} دقيقة. افتح تفاصيل الحصة: {رابط} | You’re teaching a {minutes}-minute {subject} trial on {when}. Open the class details: {link} |
| Booking changed | Current participants | تغيّرت تفاصيل الحصة التجريبية. الموعد الحالي {موعد}. راجع التفاصيل قبل الدخول: {رابط} | Your trial details changed. The current time is {when}. Check the updated class before joining: {link} |
| Assignment removed | Previous teacher | أُزيلت الحصة التجريبية بتاريخ {موعد} من جدولك. راجع جدولك المحدّث: {رابط} | The trial on {when} was removed from your schedule. View your updated timetable: {link} |
| Class cancelled | Family and teacher | أُلغيت الحصة التجريبية بتاريخ {موعد}. راجع جدولك: {رابط} | The trial on {when} was cancelled. View your updated schedule: {link} |
| SESSION_REMINDER at join-window opening | Family and teacher | تبدأ الحصة التجريبية في {موعد}. يمكنك الآن فتح صفحة الدخول: {رابط} | Your trial starts at {when}. You can now open the join page: {link} |
| SESSION_START at scheduled start | Family and teacher | حان موعد الحصة التجريبية. ادخل عبر المنصة: {رابط} | It’s time for your trial. Join through the platform: {link} |
| Missing report | Teacher | حصة {موعد} التجريبية تنتظر تقريرك. افتح النموذج: {رابط} | Your trial on {when} is awaiting its report. Open the form: {link} |
| Report submitted / returned | Reviewer / teacher respectively | تقرير تجربة جاهز للمراجعة: {رابط} / أُعيد تقريرك للتعديل. افتح سبب الإعادة: {رابط} | A trial report is ready for review: {link} / Your report needs a revision. View the reviewer’s note: {link} |
| Completion approved | Family | اكتملت الحصة التجريبية لـ{طفل}. راجع الخطوة التالية في حسابك: {رابط} | The trial for {learner} is complete. Your next step is in your account: {link} |
| Approved absence | Responsible staff / family respectively | توجد حالة غياب تنتظر قرارك: {رابط} / تراجع الأكاديمية نتيجة الموعد التجريبي. يمكنك متابعة القرار في حسابك: {رابط} | A trial absence needs your decision: {link} / The academy is reviewing the trial outcome. Follow the decision in your account: {link} |
| Opportunity closed / extra grant | Family | أُغلقت هذه الفرصة بعد المراجعة. للتواصل مع الأكاديمية: {رابط} / أُتيحت فرصة تجريبية إضافية لـ{طفل}. اختر وقتًا مفضلًا: {رابط} | This opportunity was closed after review. Contact the academy: {link} / An additional trial is available for {learner}. Choose a preferred time: {link} |
| Exception escalation / uncertain delivery | Responsible Admin | طلب فرصة إضافية ينتظر قرارك: {رابط} / تعذّر تأكيد إرسال إشعار. راجع سجل الرسائل: {رابط} | An additional trial request needs your decision: {link} / A notification needs attention. Review its sending history: {link} |
| First subscription payment verified | Authorized payer only | تم تأكيد دفع الاشتراك الأول لـ{طفل}. تفاصيل الاشتراك في حسابك: {رابط} | Payment for the first subscription for {learner} has been confirmed. View the subscription in your account: {link} |

Create notification jobs in the domain transaction; send after commit using the existing worker and OpenWA interface. Prefer a variant of the existing session/report/payment event to a second producer. One extra-grant decision needs one family notice. Use the in-app queue for provider outages. Keep credentials, raw Zoom URLs, contact numbers and report text out of stored errors.

Deduplicate by academy, stable event/revision, type and recipient. Update or cancel pending reminders on reschedule; version new reminders if the prior reminder was already sent. Recheck assignment, ownership, window, schedule version and cancellation just before sending. Shared phone numbers do not establish shared access. Expose PENDING, PROCESSING, SENT, FAILED and CANCELLED. Mark delivered/read only on matching provider evidence. Handle late and duplicate receipts monotonically. Follow the existing transient retry policy (up to three sends with two- and ten-minute delays); distinguish provider readiness, permanent failure and uncertain acceptance. Never silently retry an uncertain or interrupted send; allow an audited authorized decision after checking duplication risk.

## Verification and conditional release

- Use loopback-only disposable PostgreSQL, synthetic data, explicit DATABASE_URL and DIRECT_URL, a test-only provider and no real credentials. Inspect the Playwright configuration before starting servers. Test fresh migration history and upgrade from an older synthetic dataset. Compare generated Prisma Client, schema, catalog, partial indexes, payroll keys and TrialEvent.eventType → event_type. Preserve applied migrations.
- Run simultaneous independent transactions for request/request, schedule/schedule, grant/retry, request/direct schedule and payment/eligibility. Check row counts, ownership, events and no partial writes. Cover paid history, zero credits, two siblings, shared contact details, cross-academy denial and a new child under an existing guardian.
- Test settled and returned reports, absent/closed and extra-grant paths, effective rate changes, missing-rate rollback, multiple group reports, paid-session control and duplicate payment notifications. A failed payment or invalid signature creates zero conversions. Review finance-free network responses as Supervisor and guarded Student.
- Test schedule changes before/after reminder dispatch, teacher reassignment, cancellation during processing, multiple workers, invalid recipient, transient failure and uncertain acceptance. Check content, language, links, number of jobs and redaction.
- In a real browser verify both locales, light/dark, keyboard/focus, touch actions, mobile overflow, refresh/back, offline/error recovery, two-device drafts and local-time boundaries including ambiguous/nonexistent times. Record each transition against the matching database record. Run relevant tests, full Jest, typecheck, lint, Prisma validation/generation, build, translation usage/parity and git diff --check in isolation.
- Record revision, command, fixtures and redacted evidence per phase. For future separately authorized release, rehearse additive migration and rollback compatibility, stage worker support before new job producers and monitor failures and queue age. On disclosure, duplicate financial records or misdelivery, stop the affected producer, retain evidence and reconcile accepted sends. Use authorized compensating ledger entries. Local implementation excludes production DB access, deployment, push, live sends and ad spend.
