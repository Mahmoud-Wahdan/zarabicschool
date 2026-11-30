# Copilot instructions for ZarabicSchool

Before project work, read [`docs/context/README.md`](../docs/context/README.md), then consult the relevant canonical documents it links to, especially `docs/CONTEXT.md` and `docs/INSTRUCTIONS.md`. The shared context is an index, not a replacement for those sources.

- Inspect Git status and preserve existing changes before editing.
- Do not invent business rules. Record conflicts/open decisions in `docs/context/DECISIONS.md` and stop before dependent implementation.
- Reuse existing app architecture and components; keep server-side role/academy authorization, financial integrity and Arabic RTL / English LTR behavior.
- The active authorized implementation workspace is `G:\programming\zarabicschool` on the existing `remove_overTime_addsomeFetueres` branch; do not create another worktree unless the owner requests one.
- Follow the active task's authorization. Local development and isolated non-production testing are authorized for the approved Free Trial scope; never test against production.
- Do not use Codex or delegate to Antigravity. Do not make destructive migrations, modify production data, deploy or push without approval.
