# Supervisor Rescheduling Queue Design

## Intent

Give Supervisors a direct operational view of pending teacher rescheduling requests, without duplicating the existing `SessionRequest` flow or exposing financial data.

## Approved behavior

- Count only `SessionChangeRequest` rows with `status = PENDING` in the Supervisor's academy.
- Display the count as a separate Supervisor dashboard action.
- Link to `/admin/sessions`, the existing Admin/Supervisor session-management page that already displays and resolves pending change requests.
- Preserve existing missing-Zoom alerts, late-report actions, and the separate `SessionRequest` action.
- Use the existing localized `ActionRow` component and Arabic/English messages. The page remains a server-rendered Server Component and inherits its existing role guard, responsive layout, error boundary, and RTL/LTR direction.
- The new query returns a scalar count only; it selects no financial or student detail fields.

## Approaches

1. **Dashboard-local server query (selected):** call a small `getPendingSessionChangeRequestCount(academyId)` helper alongside the current parallel dashboard queries. It keeps this new metric scoped to the Supervisor while reusing Prisma, the current server page, and the current resolution UI.
2. **Extend shared Admin action counts:** would couple a Supervisor-specific queue into shared Admin metrics and potentially alter the meaning of existing action totals.
3. **Create a new queue or API:** duplicates the existing Admin/Supervisor resolution page and adds an unnecessary authorization surface.

Approach 1 best preserves existing behavior and keeps authorization at the current page and queue boundaries. No new state, schema, API, dependency, or migration is needed.

## Verification

Add a focused unit test asserting the helper counts only pending requests for the supplied academy. Add a role-scoped browser test using the established test fixture to confirm the new localized action links to `/admin/sessions` and the existing queue remains accessible to Supervisors. Run the focused tests, typecheck, and lint; run browser checks only against the isolated test environment.

## Not in scope

No changes to request approval behavior, `SessionRequest`, shared Admin metrics, dashboard redesign, database schema, or production data.
