# Mobile-first Free Trial delivery register

Owner direction, 2 December 2026. Begin each slice on a 390px mobile viewport in a real browser. Build the complete workflow on mobile, then check the same workflow at 1440px. Use both Arabic RTL and English LTR. Write plans, specs, evidence and Shared Context in English. Product copy stays bilingual.

| Order | Deliverable | Evidence required to close | Status |
|---|---|---|---|
| 1. Baseline | Record checkout, local changes, route/action inventory and safe test endpoints. Inspect the working UI from normal navigation. | Commit and environment, two mobile journeys, reproducible failures and a source/runtime distinction | Open |
| 2. Student and Guardian | Show eligibility, selected child, request, preferred time, pending decision and confirmed class. Support existing students and verified new-child intake. | Mobile request, refresh, retry, child switch and attempts to view another household. Verify persisted records. | Open |
| 3. Staff operations | Make Admin and Supervisor queues actionable: schedule from a request or directly, decline, edit, cancel and handle conflicts. Admin can grant exceptions with reasons. | Guardian requests → Supervisor schedules → Guardian sees the same child's teacher and final time. Repeat with a genuine teacher conflict, in both languages. | Open |
| 4. Class, report and payment | Teacher report, review, absence disposition, payroll settlement and verified first payment | Real PostgreSQL transaction, replay and rollback evidence. Exactly one eligible teacher credit and no paid lesson debit for a trial. | Open |
| 5. WhatsApp | Route each committed event to the authorized recipient in their locale | Simulated provider, persisted jobs, retry, stale reminder, reassignment and uncertain-send cases | Open |
| 6. Role dashboards | Supervisor operations, Admin actions, Teacher day, Student next steps and Guardian child selection | All five roles complete their primary task on mobile and desktop. Check API responses for sensitive fields. | Open |
| 7. Search and acquisition | Public SEO, consent boundaries, GTM/GA4 measurement, then bilingual Search campaign drafts | Mobile landing-to-application journey, intercepted network evidence, sanitized payloads, validated campaign destinations and local configuration handoff | Open |

Run the first vertical slice across steps 2 and 3 before polishing either dashboard. Earlier documents use F1 for booking, F2 for settlement, F3 for communications and dashboards, and G1–G5 for acquisition. Use the order above to deliver them.

For each row record date, tested revision, fixtures, commands, result and evidence path. Record blocked tests and continue independent local work. Keep a row open until its essential browser and database checks pass.

[Experience and acceptance plan](../superpowers/plans/2026-12-01-free-trial-experience.md) · [Acquisition specification](../superpowers/specs/2026-12-02-google-acquisition.md) · [Acquisition implementation plan](../superpowers/plans/2026-12-02-google-acquisition.md)

## 2026-12-02 baseline and first Guardian slice

- Checkout: `0b97d2c` on `remove_overTime_addsomeFetueres`, with seven pre-existing documentation edits preserved. The current source includes the Guardian and Student trial cards, the shared Admin/Supervisor trial queue, scheduling, report review, disposition, conversion and notification jobs. Their presence does not close the runtime gates.
- Disposable PostgreSQL 17.12 is bound to `127.0.0.1:55439`. Both database URLs were set and checked against `zarabic_qa_trial`. `prisma migrate deploy` applied all 51 existing migrations to the empty database. Catalog checks confirmed the three existing trial partial indexes and the `trial_events.event_type` column.
- `node node_modules/@playwright/test/cli.js test -c playwright.trial.config.ts -g '390px' --reporter=line` runs from the login form with synthetic Guardian, sibling, Supervisor, teacher and existing conflicting class fixtures. The sandbox SWC cache required an approved host execution. The first Arabic browser run exposed Prisma P2028 in Guardian trial materialization. The dashboard now scopes trial reads and writes to the selected child. Browser rerun and desktop verification remain open.

## 2026-12-02 continuation checkpoint

Stopped at the owner's request on `remove_overTime_addsomeFetueres` at `0b97d2c` plus local changes. Preserve the original checkout and the existing documentation handoff.

- Implemented the first Guardian slice in `webapp/app/[locale]/guardian/page.tsx` and `webapp/lib/trials/dashboard.ts`. The trial card now follows the selected child, sibling links disable prefetch, and the dashboard reuses an available entitlement without repeating the eligibility lookup. Removed a redundant wrapper that referenced the missing `dashboard.guardian.trialSection` key in both locales.
- Added `webapp/playwright.trial.config.ts` and `webapp/e2e/free-trial.spec.ts`. The suite signs in through the real login UI, uses a separate synthetic academy per case, and checks two children, a seeded overlapping class, HTTP responses, selected-child rendering and persisted booking rows at 390px and 1440px.
- Verified all 51 existing migrations on empty PostgreSQL 17.12, the three trial partial unique indexes and `trial_events.event_type`. The four existing trial Jest suites passed 19 tests. TypeScript passed before the last dashboard optimization. `git diff --check` passed.
- The first browser runs reached the local login and Guardian dashboard. Prisma P2028 first occurred during trial materialization and then recurred on a redundant eligibility query. The latest dashboard optimization followed that reproduction. The rerun was interrupted at the owner's request. The successful booking, real HTTP 409 and localized recovery still need browser evidence. Desktop and phases 2 through 7 remain open. See `webapp/.next/dev/logs/next-development.log` for the last reproduction if it has not been replaced.
- The database was stopped cleanly. From `webapp`, restart it in a dedicated terminal with `& ./e2e/.run/package/native/bin/postgres.exe -D ./e2e/.run/trial-pgdata -h 127.0.0.1 -p 55439`. The binary archive and initialized data directory are already in the ignored `e2e/.run` folder. On this Windows sandbox, `pg_ctl start` failed with restricted-token error 87, while the foreground command worked. The browser runner needed approved host execution because SWC rejected the sandbox cache owner.
- Before any connecting command, set and verify both `DATABASE_URL` and `DIRECT_URL` as `postgresql://trial_qa@127.0.0.1:55439/zarabic_qa_trial`. Run `node node_modules/@playwright/test/cli.js test -c playwright.trial.config.ts -g '390px' --reporter=line`, then run the 1440px tests after the mobile workflow passes. The legacy Playwright configuration still refers to missing setup files and can inherit real provider configuration.
- Source inspection found that the staff scheduling fallback references a missing `trialManagementUI.requestFailed` translation, and the shared trial staff page fetches conversion data for Supervisor. Reproduce the conflict in the browser and inspect the serialized Supervisor payload before closing those gaps. No commit, push, deployment, live message, live payment or production data access occurred.

### Mobile rerun and family card regressions

On 2026-12-02 the current working diff already included the missing fallback in both locales, teacher conflict copy, Supervisor route access, and Supervisor conversion filtering in the staff page and list API. These uncommitted changes do not identify their author. The browser gate remains open.

This continuation labeled the confirmed schedule in both locales, displayed it in the viewer's timezone, hid a cancelled occurrence's time on rebooking, and made the family card reflect a fresh pending request or a closed no-show decision. The browser scenario now also asserts the confirmed UTC instant in the rendered time element and the displayed timezone.

Focused Jest on the isolated configuration passed 19 existing tests across trial booking, eligibility, entitlement and management, and three new family-card regression tests. The two 390px Playwright journeys did not produce a pass. The Arabic run received HTTP 401 on the credentials callback. English login succeeded, then the Guardian dashboard logged a Prisma socket timeout during the report activity aggregate. A later connection probe to the local QA listener was refused. The cause of the interruption is unconfirmed. Neither a successful booking nor a corrected 409 was verified in this run.

Resume by checking the disposable PostgreSQL process and logs, verifying the synthetic login and monitoring the local listener through a full 390px run. Use the earlier restart instructions and the guarded trial Playwright config. Keep the Arabic/English mobile and desktop gates open until verified.
