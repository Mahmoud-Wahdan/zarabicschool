# Supervisor Rescheduling Queue Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add a correctly scoped pending `SessionChangeRequest` action to the Supervisor dashboard.

**Architecture:** Keep the existing Supervisor page as a Server Component, query only a scalar count scoped by the authorized user's academy, and link to the current Admin/Supervisor session-management screen. Reuse its `SessionChangeRequest` queue and the existing localized `ActionRow`.

**Tech Stack:** Next.js 16 App Router, React, TypeScript, Prisma 7, `next-intl`, Jest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-supervisor-reschedule-queue-design.md`, `docs/specs/deferred-dashboard-improvements.md`.

**Baseline:** No existing Jest test directly covers the Supervisor dashboard or `SessionChangeRequest` queue. The targeted baseline could not be run: both `npm test -- --runInBand` and `npm test -- --maxWorkers=50%` were denied before Jest started because the command runner reported that no interactive user response was available. Zero tests ran; this is blocked, not a pass.

## Global Constraints

- Keep all reads scoped by the authenticated user's `academyId`.
- Supervisor surfaces remain operational-only and must not receive financial fields.
- Preserve the existing Zoom alert, overdue-report actions, and `SessionRequest` workflow.
- Keep Arabic and English localization in key parity and RTL/LTR compatibility.
- Reuse existing UI components; add no dependency, API, model, migration, or parallel queue.
- Never run tests against production or mutate production data.

## Review Focus

1. A resolved/rejected request is excluded from the count; test pending versus non-pending statuses.
2. Another academy's pending request is excluded; assert the query includes the current `academyId`.
3. A Supervisor can reach the existing resolution page but cannot gain any financial data.
4. The action remains separately labeled and counted from the unrelated `SessionRequest` queue.
5. The action remains usable in Arabic RTL, English LTR, and the existing mobile dashboard layout.

---

### Task 1: Add the academy-scoped pending count

**Files:**
- Create: `webapp/lib/dashboard/supervisor-change-requests.ts`
- Test: `webapp/tests/supervisor-change-requests.test.ts`

**Interface:**
- Produces `getPendingSessionChangeRequestCount(academyId: string): Promise<number>`.
- The function uses `prisma.sessionChangeRequest.count` with `where: { academyId, status: "PENDING" }` and returns only the count.

- [x] Write the focused test asserting the Prisma call's exact academy/status filter and returned count.
- [ ] Run the red phase. **Blocked:** the initial runner attempts were denied before startup; the later passing run only confirms green.
- [x] Implement the minimal server-side helper.
- [x] Re-run the focused Jest test: 1 suite / 1 test passed with a local-only dummy `DATABASE_URL`; used an explicit portable `--testMatch` because default discovery mishandles the Windows `.worktrees` path.
- [ ] Commit the helper and its focused test on the isolated feature branch.

### Task 2: Surface the action on the Supervisor dashboard

**Files:**
- Modify: `webapp/app/[locale]/supervisor/page.tsx`
- Modify: `webapp/messages/ar.json`
- Modify: `webapp/messages/en.json`
- Test: `webapp/e2e/supervisor-change-requests.spec.ts`

**Behavior:**
- Fetch the helper result inside the page's existing `Promise.all`.
- Render one `ActionRow` linking to `/admin/sessions`, with a distinct `supervisorDash` localized label and the pending-change-request count.
- Include the new count in the action total but do not merge it into the existing SessionRequest row or nav badge.
- Keep the dashboard server rendered; the scalar count exposes no finance or student detail data.

- [x] Add a Playwright assertion for the distinct action, existing queue navigation, locale direction, and mobile overflow.
- [ ] Run the targeted E2E spec against an isolated test environment. **Blocked:** Playwright config points to missing `e2e/support/global-setup.ts`; no local PostgreSQL service is available for the isolated fixture. Browser assertions are not verified.
- [x] Add matching Arabic and English strings; parse both JSON files and confirm the action key exists in each.
- [x] Wire the helper and localized action into the existing page and parallel fetch.
- [x] Focused Jest, `npm run typecheck`, and ESLint on all changed code/test files pass. E2E remains blocked.
- [x] Review the final diff and update `docs/specs/PROGRESS.md`, the original checkout's `docs/context/CURRENT_STATE.md`, and this worktree ledger with exact verification evidence and blocked checks.
- [ ] Commit the dashboard and localization changes on the isolated feature branch; defer until browser verification is available.

## Migration and rollback

No schema change or migration is required. Rollback is a code-only revert of the helper, dashboard row, and locale strings; it does not affect request records.
