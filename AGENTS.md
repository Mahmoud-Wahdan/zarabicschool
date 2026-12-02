# Repository instructions

- Start project work at [`docs/context/README.md`](docs/context/README.md), then read the relevant canonical documents named there. The shared context is a concise index and does not replace `docs/CONTEXT.md` or `docs/INSTRUCTIONS.md`.
- Record conflicts between current scope and historical decisions in `docs/context/DECISIONS.md`; do not invent business rules.
- Active authorized implementation workspace: `G:\programming\zarabicschool` on the existing `remove_overTime_addsomeFetueres` branch. Do not create another worktree unless the owner explicitly requests one.
- Preserve existing changes and follow the current task's authorization limits. Local development and isolated test databases are authorized for the approved Free Trial scope. Never access or modify production data, deploy, or push remotely.
- For the Next.js application, also follow [`webapp/AGENTS.md`](webapp/AGENTS.md).
- Feature completion requires discoverable, functional role UIs for every approved workflow. No Read-Only Admin Management: Admin surfaces must expose authorized actions; Supervisor surfaces must be operational and finance-free; every visible action must call real backend functionality.
- Keep Prisma schema, generated Client, migrations and actual database structure consistent. Never rewrite applied migrations, weaken constraints, make destructive cosmetic changes, or alter working payroll structures; preserve the `TrialEvent.eventType` → `event_type` mapping.
- Review every new migration, preserve existing data/integrity constraints, and never modify production data or apply production migrations without explicit authorization.