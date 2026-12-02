<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Shared project context

Before ZarabicSchool work, read [`../docs/context/README.md`](../docs/context/README.md) and follow its links to the canonical project instructions and business rules. The shared context supplements this generated Next.js guidance; it does not replace it.

The active implementation workspace is the repository's original checkout on `remove_overTime_addsomeFetueres`, as explicitly directed by the owner. Do not create or switch to another worktree. Local test execution is authorized for the approved Free Trial work, but tests must use an isolated non-production database only.

## Feature completion
- Backend implementation alone does not complete an approved user-facing workflow. Make each workflow discoverable through normal navigation and operable in the relevant role UI.
- No Read-Only Admin Management: Admin management screens must expose all authorized actions. Supervisor screens must expose authorized operational actions and must not return or render financial information.
- Connect every visible action to real backend behavior; do not ship placeholder or simulated production controls. Verify end-to-end workflows and do not claim completion while essential integration tests remain blocked.

## Database safety
- Keep Prisma schema, generated Prisma Client, migration SQL, and actual database structure consistent.
- Never edit previously applied migrations, weaken integrity constraints, or use destructive changes to remove cosmetic differences. Preserve payroll foreign keys/indexes and the corrected `TrialEvent.eventType` mapping to `event_type`.
- Do not rename existing database columns unnecessarily. Review new migrations and verify compatibility before release; never modify production data or apply production migrations without explicit authorization.
