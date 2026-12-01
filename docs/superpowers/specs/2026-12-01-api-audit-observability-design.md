# API Request Audit and Error Observability

## Intent

Audit the Next.js API and worker request boundaries, fix confirmed functional defects, and make failures diagnosable without exposing applicant, student, guardian, teacher, authentication, payment, or provider data. The immediate incident is a mobile `POST /api/applications` returning a schema-validation 400; the production payload and rejected field are not available locally.

## Goals and non-goals

- Complete the incident investigation before expanding into the route inventory.
- Preserve the current API architecture and the in-progress Free Trial changes.
- Keep public API behavior and localized user feedback understandable.
- Add low-volume structured logs using existing platform output; do not add dependencies or paid services.
- Inventory all route methods, frontend callers, worker requests, contracts, authorization, validation, status codes, concurrency, and financial boundaries; report confirmed defects separately from risks.
- Do not rewrite endpoints, access production data, run Playwright, alter provider configuration, deploy, push, or commit.

## Approaches

1. Rewrite all handlers behind a new middleware/request framework. Rejected: too broad for an audit, risks the active Free Trial changes, and can alter existing contracts.
2. Log request/response bodies or send events to a hosted service. Rejected: violates privacy and cost constraints.
3. Use a small allowlisted JSON console logger, compatible with Next.js/Vercel and the existing worker. Preserve route behavior and instrument only useful failure/workflow boundaries. **Selected** because the repository already emits platform console logs and has no reusable application logger.

## Phase 1 design

- Trace the client payload, every HTTP 400 return, schema validation, normalization, subject checks, and anti-spam behavior.
- Do not change numeric coercion based only on a plausible localized-digit failure. The request payload from the failing mobile submission is required to confirm that cause.
- On the existing schema-validation path, record only a generated request ID, route/method, status, duration, deployment environment, and Zod issue paths/codes; never log field values or exception text.
- Correct confirmed nested-field error-path handling and localized field feedback with regression tests, keeping unrelated request behavior unchanged.
- If the incident remains unconfirmed, document the missing safe evidence needed to resolve it.

## Phase 1 evidence — `POST /api/applications`

The reported phrase, “Please correct the highlighted fields,” is emitted by the `applicationSchema.safeParse` failure at `webapp/app/api/applications/route.ts`. That establishes the handler validation branch; it does not identify which field in the production mobile payload failed.

The POST handler's HTTP 400 returns are:

| Branch | Returned code | Reached |
|---|---|---|
| Multipart body parsing fails | `INVALID_FORM_DATA` | Before schema parsing |
| Multipart `data` field absent | `INVALID_PAYLOAD` | Before schema parsing |
| Multipart `data` JSON malformed | `INVALID_JSON` | Before schema parsing |
| JSON request body malformed | `INVALID_JSON` | Before schema parsing |
| Type-specific Zod validation fails | `VALIDATION_ERROR` | Before database subject lookup; this is the confirmed response path |
| Audio attached to a non-teacher application | `VALIDATION_ERROR` | After schema validation |
| Audio signature/type is not allowed | `INVALID_AUDIO_TYPE` | After schema validation |
| Submitted subject is not active/recognized | `VALIDATION_ERROR` | After academy/subject database reads |

The current form serializes Guardian child age and Teacher experience from string state with `parseInt(value, 10) || 0`. Arabic-Indic digits such as `١٠` reproduce as `NaN` in Node and therefore serialize as `0`; the Guardian schema rejects ages below 3. This is a credible mobile-keyboard/autofill trigger, but no failed-device payload or `fieldErrors` response was provided, so it remains **unconfirmed** and was not changed.

Other inspected inputs: the form currently sends the fixed valid IANA timezone `Africa/Cairo`; the phone normalizer accepts Arabic-Indic/Persian digits and standard international/Egyptian formats; optional email and blank optional text fields are omitted safely; a filled honeypot returns a fake 201 before DB/storage work, and the per-IP limiter returns 429 rather than 400.

Confirmed feedback defect: Zod's `flatten().fieldErrors` groups a nested `children[0].age` issue under `children`, while the form reads `children.0.age`; the child field therefore receives no matching error. Arabic UI also previously displayed raw English Zod messages. The route now maps issue paths to dotted keys; the client replaces server-language details with localized field-level text. A privacy-safe schema-failure log records timestamp, request ID, static route/method/status, duration, environment, application error code/category, paths, and Zod codes only.

**Remaining incident evidence:** capture a single failed mobile response's `error.fieldErrors` keys (or the matching server diagnostic's `issues[].path` and `issues[].code`) plus request ID and deployment environment. Do not collect or transmit the request body or field values. Until that is available, the mobile-specific invalid field and the numeric-digit hypothesis remain unverified.

## Phase 2 API inventory

Static inventory from `webapp/app/api/**/route.ts`: **95 route files**. Paths below use `:name` for dynamic segments. `OPTIONS` is not explicitly exported; the installed Next.js Route Handler documentation says Next.js supplies an `OPTIONS` response when absent. The NextAuth catch-all uses aliased handler exports, so the method scanner did not identify its methods; confirm from that route before marking the inventory closed.

| Route | Exported methods |
|---|---|
| `/api/admin/assignments` | GET, POST |
| `/api/admin/assignments/needs-teacher` | GET |
| `/api/admin/assignments/:id` | PATCH |
| `/api/admin/billing/exchange-rates` | GET, POST |
| `/api/admin/billing/plans` | GET, POST |
| `/api/admin/billing/plans/:id` | PATCH |
| `/api/admin/billing/plans/:id/paymob-plan` | POST |
| `/api/admin/billing/settings/pay-per-session` | GET, POST |
| `/api/admin/enrollments` | GET, POST, DELETE |
| `/api/admin/invoices/:id/evidence` | GET |
| `/api/admin/messages` | POST |
| `/api/admin/profiles` | GET, POST |
| `/api/admin/profiles/:id` | PATCH |
| `/api/admin/reconciliation/export` | GET |
| `/api/admin/schedule-board` | GET |
| `/api/admin/settings/class-remarks` | GET, PUT |
| `/api/admin/settings/join-window` | GET, PUT |
| `/api/admin/settings/renewal-grace-days` | GET, PUT |
| `/api/admin/settings/teacher-hours-threshold` | GET, PUT |
| `/api/admin/settings/whatsapp-number` | GET, PUT |
| `/api/admin/teacher-rates` | GET, POST |
| `/api/admin/teacher-rates/default` | POST |
| `/api/admin/teacher-rates/policy` | POST |
| `/api/admin/teacher-subjects` | POST, DELETE |
| `/api/admin/teachers/:id/approve` | POST |
| `/api/admin/teachers/:id/context` | GET |
| `/api/admin/trial-requests/:requestId/review` | POST |
| `/api/admin/trial-requests/:requestId/schedule` | POST |
| `/api/admin/trials` | GET |
| `/api/admin/trials/:entitlementId/disposition` | POST |
| `/api/admin/users` | GET, POST |
| `/api/admin/users/:id` | PATCH |
| `/api/admin/users/:id/password` | POST |
| `/api/admin/users/:id/sessions/revoke` | POST |
| `/api/admin/whatsapp/health` | GET |
| `/api/announcements` | GET, POST |
| `/api/announcements/recipients` | GET |
| `/api/applications` | GET, POST |
| `/api/applications/:id` | GET |
| `/api/applications/:id/approve` | POST |
| `/api/applications/:id/identity-review` | POST |
| `/api/applications/:id/media` | GET |
| `/api/applications/:id/reject` | POST |
| `/api/applications/:id/review` | POST |
| `/api/auth/change-password` | POST |
| `/api/auth/:...nextauth` | GET, POST (aliased `handler` exports confirmed) |
| `/api/billing/subscriptions` | GET, POST |
| `/api/billing/subscriptions/:id/cancel` | POST |
| `/api/complaints` | POST |
| `/api/complaints/parties` | GET |
| `/api/complaints/:id` | PATCH |
| `/api/invoices` | GET, POST |
| `/api/invoices/:id` | GET |
| `/api/invoices/:id/checkout` | POST |
| `/api/invoices/:id/confirm` | POST |
| `/api/invoices/:id/proofs` | POST |
| `/api/invoices/:id/proofs/:proofId` | POST |
| `/api/invoices/:id/refund-request` | POST |
| `/api/invoices/:id/refunds` | GET, POST |
| `/api/invoices/:id/send-link` | POST |
| `/api/me/profile` | PATCH |
| `/api/me/timezone` | POST |
| `/api/monthly-reports` | GET, POST |
| `/api/monthly-reports/:id` | GET, PATCH |
| `/api/notifications` | GET |
| `/api/notifications/badge` | GET, POST |
| `/api/notifications/read` | POST |
| `/api/payments/paymob/subscription-webhook` | POST |
| `/api/payments/paymob/webhook` | POST |
| `/api/payroll/adjustments` | GET, POST |
| `/api/payroll/adjustments/:id/reverse` | POST |
| `/api/payroll/disbursements` | POST |
| `/api/refund-requests` | GET |
| `/api/refund-requests/:id/reject` | POST |
| `/api/reports/:id/attachments` | GET, POST |
| `/api/reports/:id/attachments/:attachmentId` | GET |
| `/api/reports/:id/review` | POST |
| `/api/session-change-requests/:id` | PATCH |
| `/api/session-requests/:id/review` | POST |
| `/api/sessions` | GET, POST |
| `/api/sessions/recurrences` | POST |
| `/api/sessions/recurrences/:id/link` | PATCH |
| `/api/sessions/:id` | PATCH |
| `/api/sessions/:id/change-request` | POST |
| `/api/sessions/:id/evaluations` | GET, POST |
| `/api/sessions/:id/join` | GET |
| `/api/sessions/:id/link` | GET, PATCH |
| `/api/sessions/:id/replacement` | POST |
| `/api/sessions/:id/session-request` | POST |
| `/api/sessions/:id/students/:studentId/attendance-resolution` | GET, POST |
| `/api/sessions/:id/students/:studentId/report` | GET, POST |
| `/api/subjects` | GET, POST |
| `/api/subjects/:id` | PATCH |
| `/api/trials` | GET, POST |
| `/api/whatsapp/status` | POST |

### Frontend request traces

The client source scan found **79 literal `fetch` call sites** under `webapp/app` outside `app/api`; additional calls use shared helpers, variable URLs, polling constants, or browser links, so 79 is not the total request count. Route paths use the dynamic forms above. The corresponding feature-to-handler groups are:

| Client area | Caller files / request family |
|---|---|
| Public application and Admin review | `app/[locale]/apply/apply-form.tsx` → `/api/applications`; Admin application review/audio components → `/api/applications/:id/{review,approve,reject,media}` |
| Authentication and account | Login → `/api/auth/session`; password change → `/api/auth/change-password`; profile/time zone forms and device sync → `/api/me/{profile,timezone}` |
| Admin operations | Assignment, profile, enrollment, session-management, subject, and privileged-user panels → `/api/admin/{assignments,profiles,teachers,teacher-subjects,enrollments,users}`, `/api/sessions/**`, `/api/session-change-requests/:id`, `/api/subjects` |
| Teacher reports | Monthly report form → `/api/monthly-reports`; session report and attachment components → `/api/sessions/:id/students/:studentId/report`, `/api/reports/:id/attachments/**` |
| Free Trial | Student/Guardian request form → `POST /api/trials`; Admin trial overview currently renders server-side data directly. No frontend caller was found for the Admin booking review, scheduling, or no-show disposition APIs. |
| Shared operational components | Announcements, complaints, evaluations, invoices/refunds, notifications, payroll, schedule board, session requests, trials, and WhatsApp panels call their corresponding `/api/{announcements,complaints,sessions,invoices,refund-requests,notifications,payroll,admin,sessions,trials}` handlers listed above |

Additional non-literal call paths found: `admin-billing-panel.tsx` uses its `send(url, method, body)` helper for billing plans/exchange rates/session limits; session management uses `submitSmartForm` for `/api/sessions` and recurrence creation; privileged-user and payroll panels construct URLs before calling fetch; `notifications/badge-provider.tsx` exposes `/api/notifications/badge` to its polling consumer. Browser links/downloads target `/api/admin/reconciliation/export`, `/api/admin/invoices/:id/evidence`, and `/api/sessions/:id/join`. The monthly-report `action=` forms perform localized GET navigation/filtering, not API mutations; no `use server` directives were found in the app scan.

Page/server-rendered data generally uses the DAL and Prisma directly rather than making an HTTP request back into the same app; the worker uses database-polled jobs and provider interfaces. The final audit below records direct handler contracts and identifies webhooks/worker events separately from browser `fetch` callers.

### Phase 2 audit result

**Coverage:** A checkout-local scan confirmed 95/95 `route.ts` files and 128 explicit HTTP method bindings (including aliased NextAuth GET/POST); the table above covers every path and method. Next.js 16 supplies `OPTIONS` when a route does not export it. The static guard scan found role/session guards on ordinary APIs; state-changing handlers use the shared same-origin guard or their documented server-to-server signature check. Special boundaries are NextAuth, public/rate-limited application submission, signed Paymob transaction/subscription callbacks, and the HMAC-signed OpenWA delivery callback. A separate scan counted 79 literal frontend `fetch` sites; wrapper/variable URLs and server-side DAL reads mean that is not the total request count.

The request/response contract is not globally uniform: Zod failures commonly return `error.fields`, while `/api/applications` returns `error.fieldErrors`; some routes use `errorResponse`, others construct JSON directly. The application form consumes `fieldErrors`, and its nested-path/localization regression is fixed in Phase 1. This inconsistency is a **Low risk** for feature-specific clients, not evidence that every caller mishandles errors; no blanket response rewrite is proposed.

**Reviewed invariants:** The higher-impact paths were checked directly. API role helpers bind the active session to the current user/session version; reviewed application, invoice, report, session, and trial resource queries are academy-scoped and use role/relationship checks. Invoice checkout uses an invoice-row lock and deterministic attempt idempotency; signed payment events are HMAC-verified, matched by the stored provider order, and settled transactionally with unique-event protection. Payroll adjustments/disbursements use append-only ledger rows and idempotency keys; approved report settlement groups attendance, subscription deduction, teacher credit, and archival in one transaction. Notifications are queued in the database with deduplication and worker retry states. OpenWA and Cloudinary requests have explicit timeouts; the inspected Paymob `fetch` wrapper does not. No credentials or raw provider response bodies are intentionally logged in the reviewed payment path.

**Findings, ranked by user impact:**

| Severity | Finding | Status / evidence |
|---|---|---|
| Critical | None confirmed in the reviewed code. No production traffic or exploit testing was performed. | No finding |
| High | None confirmed in the reviewed code. | No finding |
| Medium | Concurrent identical public applications can pass the recent-duplicate `findFirst` check before either insert commits; the Application model has a non-unique lookup index, not an idempotency constraint. | Potential race at `app/api/applications/route.ts` duplicate-check/create and `prisma/schema.prisma` Application indexes. No concurrency test was run; avoid a migration or changing duplicate policy without approval. |
| Medium | Trial booking creation checks for an existing pending request and then inserts without locking the entitlement or a unique active-request constraint; scheduling similarly reads a pending request and later updates it unconditionally. Parallel retries may create duplicate requests or trial sessions. | Potential concurrency risk at `lib/trials/requests.ts` and `lib/trials/scheduling.ts`; `TrialBookingRequest` only has a non-unique index and `TrialSession` has no unique entitlement constraint. No isolated concurrency test was run. |
| Medium | The Admin Free Trial page is read-only and no frontend caller for the review/schedule/disposition POST APIs was found, leaving those lifecycle actions unavailable through the current UI. | Confirmed by the caller scan and `app/[locale]/admin/trials/page.tsx`; backend endpoints exist. UI behavior/design is not expanded in this audit. |
| Medium | Paymob provider `fetch` calls have no explicit abort timeout, unlike OpenWA and Cloudinary; a stalled upstream may leave an invoice attempt in `CREATED` and keep the API request open. | Confirmed code-level timeout gap in `lib/payments/paymob.ts`; runtime impact is a risk, not reproduced. Provider configuration was not changed. |
| Low | `app/_components/trials/trial-request-form.tsx` has a `try/finally` but no `catch`; network/JSON failures reject the submit handler without localized failure feedback. | Confirmed caller error-handling gap; no UI behavior changes made in this API-focused pass. |

The mobile-specific `/api/applications` failure field remains **unconfirmed** because no rejected mobile payload or safe issue-path/code diagnostic was supplied. The numeric Unicode-digit coercion remains unchanged. The new validation diagnostics will help resolve it without collecting the request body.

**Audit limits:** Route/method and guard coverage is complete; direct semantic review concentrated on public intake, account/authentication, Free Trial, session/report, financial, webhook, and worker boundaries. Lower-risk settings/catalog handlers were summarized by role/schema/status and were not individually replayed. This is a static code audit, not a production or end-to-end runtime certification.

## Phase 3 — structured logging

`webapp/lib/observability/logger.ts` provides a dependency-free JSON event logger through the platform console. Each event includes an ISO timestamp, deployment environment, fixed level (`DEBUG`, `INFO`, `WARN`, or `ERROR`), and a bounded event name. Optional fields are explicitly allowlisted and validated: request/correlation UUID, static API route and method, status, duration, static error code/category, validation paths/codes, authentication/authorization category, external service and failure category, database category, retry attempt, and workflow stage.

The serializer drops unknown properties, rejects malformed or overlong values, caps validation issues, and never serializes `cause`, exception messages, provider responses, or request/response bodies. Authentication logs record only a static failure category and generated correlation ID; they do not include usernames, addresses, or throttle bucket details. Application schema failures record field paths and Zod codes, not values. Worker ticks and their stages share a correlation ID where available. Logs are emitted at selected failure/workflow boundaries rather than for every request.

Focused Jest coverage verifies event structure, safe error classification, redaction of arbitrary sensitive text and unknown fields, and authentication-throttle event privacy. The existing logger uses no paid service or new package.

## Phase 4 — verification

Final local verification:

| Check | Result |
|---|---|
| Full Jest (`npm test -- --runInBand`) | Passed: 35 suites, 173 tests |
| TypeScript (`npm run typecheck`) | Passed |
| ESLint on changed TypeScript/TSX files | Passed with 0 errors and 2 existing unused-icon warnings (`Video`, `Upload` in the apply form) |
| English/Arabic JSON key parity | Passed: 2,517 keys |
| Prisma schema validation | Passed; no migration or database connection was run |
| Production build (`npm run build`) | Passed |
| Impeccable mechanical detector on the changed application form | No findings |
| Final code review | No material findings |
| `git diff --check` | Passed after final documentation update |

No production requests or data were accessed. The production 400's rejected mobile field remains unknown; the audit does not claim that incident-specific cause is fixed. Findings and static-audit limits above remain open risks rather than verified exploits or reproduced failures.

## Constraints

- Never log passwords/hashes, OTPs, cookies, JWTs, sessions, API keys, authorization headers, full bodies, personal data, children's data, card data, raw provider responses, Zoom links, or raw exception messages.
- Preserve the existing authorized checkout/Free Trial work and all unrelated dirty files.
- Use only isolated non-production test infrastructure; no production DB, deployment, push, commit, Playwright, or Paymob/OpenWA configuration changes.
