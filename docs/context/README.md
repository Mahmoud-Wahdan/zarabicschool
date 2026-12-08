# ZarabicSchool Shared Context

Start here when taking over project work. These short files are a navigation and handoff layer, not a replacement for the existing source-of-truth documents.

| File | Purpose |
|---|---|
| [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | Product scope, current approach, constraints |
| [ARCHITECTURE_MAP.md](ARCHITECTURE_MAP.md) | Existing application boundaries and request/data flows |
| [BUSINESS_RULES.md](BUSINESS_RULES.md) | Confirmed rules, including current existing-Student trial eligibility and public identity boundaries |
| [FILE_MAP.md](FILE_MAP.md) | Important source and test paths |
| [CURRENT_STATE.md](CURRENT_STATE.md) | Git snapshot, recovered work, verification evidence and progress |
| [DECISIONS.md](DECISIONS.md) | Current scope decisions, conflicts and open questions |
| [EXPIRATION_RULES.md](EXPIRATION_RULES.md) | Lifecycle and expiry rules, with current behavior and open owner questions |
| [PAGE_INVENTORY.md](PAGE_INVENTORY.md) | All role pages, what changed and remaining UI work |
| [HANDOFF.md](HANDOFF.md) | Authorization boundary and next actions |

## Active implementation documents

**Batch 5 (current, 2026-12-08):** start at the [Batch 5 spec and traceability matrix](../superpowers/specs/2026-12-08-batch-5-design.md), its [master plan](../superpowers/plans/2026-12-08-batch-5.md) and the pending decision requests at the top of [DECISIONS.md](DECISIONS.md). The Free Trial material below stays valid as reference; its browser gates remain deferred.

**Start the mobile-first Free Trial update here.** Read the [current handoff](HANDOFF.md), then follow the [seven-phase delivery register](../specs/phase-free-trial-experience-and-acquisition.md) in order. Start each UI and acceptance slice on mobile in Arabic and English, then verify desktop. Keep implementation documentation and evidence in English. Retain bilingual product copy.

- [Free Trial experience, WhatsApp and five role dashboards](../superpowers/plans/2026-12-01-free-trial-experience.md)
- [Combined phase register and acceptance gates](../specs/phase-free-trial-experience-and-acquisition.md)
- [Google Ads, GA4, GTM and SEO specification](../superpowers/specs/2026-12-02-google-acquisition.md) and [local implementation plan](../superpowers/plans/2026-12-02-google-acquisition.md). Added 2026-12-02 for planning and CLI handoff. Account setup, publication and ad spend require separate authorization.

- Free Trial design: `../superpowers/specs/2026-11-30-free-trial-design.md`
- Free Trial implementation: `../superpowers/plans/2026-11-30-free-trial-implementation.md`
- Data Integrity design: `../superpowers/specs/2026-11-30-data-integrity-design.md`
- Data Integrity preliminary plan (implementation deferred): `../superpowers/plans/2026-11-30-data-integrity-preliminary-plan.md`
- Master implementation register: `../superpowers/plans/2026-11-30-zarabicschool-project-takeover.md`

## Canonical references

- `../CONTEXT.md` is the canonical project and business context.
- `../INSTRUCTIONS.md` contains the owner-control, security, database and test rules.
- `../specs/PROGRESS.md` is the project progress index; its dated continuation records current scope and verification, while older phase entries remain historical.
- `../specs/phase-03-schedules-sessions.md`, `../specs/phase-05-attendance-recordings.md`, `../specs/phase-06-financial-management.md`, `../specs/phase-07-admin-reports.md`, and `../specs/phase-09-decisions.md` describe the relevant existing contracts.
- `../specs/deferred-dashboard-improvements.md` is the approved source for the outstanding role-dashboard improvements.
- `../specs/test-backlog.md` records known test debt. Do not treat old test counts as evidence for the current branch.

Read this index, then the relevant canonical documents and source before implementation. If current instructions conflict with historical decisions, record the conflict in `DECISIONS.md`; do not silently invent a business rule.

## Permanent implementation and database rules

- Every approved user-facing workflow must be discoverable through normal navigation and operable in its UI. Admin management screens must expose all authorized actions; Supervisor screens must expose authorized operations without financial information. Every visible action must call real backend functionality; do not ship production placeholders or simulated controls.
- **No Read-Only Admin Management:** never deliver a read-only Admin interface for a feature that requires administrative actions.
- Verify complete workflows, not isolated components. Do not report a feature complete while essential integration tests remain blocked.
- Keep the Prisma schema, generated Client, migration SQL, and actual database structure consistent. Never edit an applied migration, weaken integrity constraints, or make destructive changes to erase cosmetic differences. Preserve payroll foreign keys/indexes and the corrected `TrialEvent.eventType` → `event_type` mapping; do not rename columns unnecessarily.
- Review every new migration before release. Never modify production data or apply production migrations without explicit authorization.

## Current stage

The Free Trial implementation exists in the current branch and is being continued against the latest owner-approved scope, including existing eligible Students and complete operational UIs. See `CURRENT_STATE.md`, the Free Trial plan, and `HANDOFF.md` for actual implementation status, verification, and blockers.
