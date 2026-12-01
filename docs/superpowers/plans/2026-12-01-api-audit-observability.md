# API Audit and Error Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Diagnose the application-submission 400, inventory the API request surface, and add privacy-safe structured observability without changing unrelated endpoint behavior.

**Architecture:** Keep Next.js Route Handlers, existing Zod validation, and the database-polled worker. Record the route inventory before introducing a shared logger; then use an allowlisted JSON console logger and instrument only useful failure/workflow boundaries.

**Tech Stack:** Next.js 16 Route Handlers, TypeScript, Zod 4, Jest, Prisma, Node.js console output, Arabic/English `next-intl` messages.

**Spec:** `docs/superpowers/specs/2026-12-01-api-audit-observability-design.md`

## Global Constraints

- Preserve all current uncommitted Free Trial and unrelated changes.
- Do not log request/response bodies, personal data, children's data, credentials, tokens, cookies, payment-card data, Zoom links, raw exception messages, or raw provider responses.
- Do not add a dependency, paid logging service, endpoint rewrite, production-data access, migration, Playwright run, commit, push, or deployment.
- Use only isolated non-production test infrastructure.
- Complete Phase 1 before the all-route audit, and the audit before shared logger rollout.
- Existing API contracts, authorization, academy scoping, financial transactions, and locale direction remain authoritative.

## Review Focus

- Arabic/Persian numeric characters in mobile numeric fields: do not infer a production fix without a captured rejected field; document and instrument validation paths.
- Nested Guardian child issue paths: assert they remain addressable as `children.<index>.<field>`.
- Arabic/English API validation errors: assert field feedback is localized and does not display raw server English.
- Sensitive exception/provider content: assert structured output excludes arbitrary messages and unapproved fields.
- Worker correlation: assert a single tick/stage can be followed without logging recipients, message content, or Zoom URLs.

---

### Task 1: Resolve application validation observability (Phase 1)

**Files:**
- Modify: `webapp/lib/validation/application.ts`
- Modify: `webapp/app/api/applications/route.ts`
- Modify: `webapp/app/[locale]/apply/apply-form.tsx`
- Modify: `webapp/messages/en.json`
- Modify: `webapp/messages/ar.json`
- Create: `webapp/tests/application-validation.test.ts`

**Interfaces:**
- Preserve the existing `error.fieldErrors` response property.
- Convert Zod issue paths to dotted strings; return only safe `path`/`code` diagnostics to server logs.
- Keep the client display localized through the existing `applyForm` namespace.

- [x] Write failing tests proving a nested `children[0].age` issue becomes `children.0.age` and English issue text is not used as Arabic field feedback.
- [x] Run only the focused application-validation Jest test and confirm it fails for those behaviors.
- [x] Implement the smallest helper and caller changes; do not normalize numeric input until production field evidence confirms it.
- [x] Add one best-effort diagnostic event for schema 400s with timestamp, generated request ID, static route/method/status, duration, environment, application error code/category, issue paths, and Zod codes only.
- [x] Rerun the focused test and confirm the nested path and localized-display assertions pass.
- [x] Confirm every 400 branch in `POST /api/applications` is documented, including JSON/form parsing, schema validation, audio type, and active-subject validation.

### Task 2: Inventory and review API requests (Phase 2)

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-api-audit-observability-design.md`
- Review only: `webapp/app/api/**/route.ts`, frontend request call sites, worker and notification request paths.

**Interfaces:**
- Documentation inventory rows identify route path, supported handler methods, caller/workflow, request/response boundary, authorization, validation, and principal status/error behavior.
- Findings use Critical/High/Medium/Low and explicitly distinguish confirmed defects from potential risks.

- [x] Inventory every `route.ts` under `webapp/app/api` and list exported HTTP methods.
- [x] Trace browser/client fetches and server-triggered API/workflow calls to their handlers; include notification and worker operations.
- [x] Review academy/role authorization, validation, response contracts, status codes, concurrency/idempotency, transaction boundaries, external service timeouts/failures, and financial invariants.
- [x] Record only evidence-backed findings; do not rewrite endpoints or change deferred Google, Paymob, or OpenWA configuration.
- [x] Confirm the route inventory covers every route file and method discovered from the checkout.

### Task 3: Add reusable structured logging (Phase 3)

**Files:**
- Create: `webapp/lib/observability/logger.ts`
- Modify: `webapp/app/api/applications/route.ts`
- Modify: selected API/workflow handlers identified by the audit
- Modify: `webapp/lib/worker/standalone.ts` and/or worker-stage boundaries identified by the audit
- Create: `webapp/tests/observability-logger.test.ts`

**Interfaces:**
- `logEvent(input)` accepts only a fixed level (`DEBUG | INFO | WARN | ERROR`), event name, and explicitly allowlisted structured fields.
- Web events can carry a generated request/correlation ID; worker tick/stage events share a tick ID.
- Unknown fields and arbitrary exception/provider text are never serialized.

- [x] Write failing tests for structured event shape, forbidden-field redaction, and sanitized exception/provider failure categories.
- [x] Run the focused logger Jest test and confirm the redaction assertions fail before implementation.
- [x] Implement a dependency-free console JSON logger with timestamp, environment, level, event, and bounded safe fields.
- [x] Migrate the Phase 1 validation event and a small set of audit-prioritized API/worker failure boundaries; avoid blanket request logging.
- [x] Run the logger tests and verify no event serializes unapproved input or exception/provider text.

### Task 4: Verify and document (Phase 4)

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-api-audit-observability-design.md`
- Modify: `docs/superpowers/plans/2026-12-01-api-audit-observability.md`

- [x] Record final route inventory, severity-ranked findings, confirmed fixes, logger conventions, and unresolved evidence/blockers in the design/audit document.
- [x] Run full Jest: `npm test -- --runInBand` (35 suites / 173 tests passed).
- [x] Run TypeScript: `npm run typecheck`.
- [x] Run targeted ESLint on all changed TypeScript/TSX files (0 errors; 2 unused-icon warnings).
- [x] Validate Arabic/English locale JSON and key parity (2,517 keys).
- [x] Run Prisma validation using the installed project command/tool without applying migrations or connecting to a database.
- [x] Run production build: `npm run build`.
- [x] Run the Impeccable detector on the changed application form (no findings).
- [x] Obtain final read-only code review (no material findings).
- [x] Run `git diff --check` and inspect the final diff/status, preserving all pre-existing work.
- [x] Update checkboxes only for completed work; report any blocked command and exact evidence.

