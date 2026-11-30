# Project Context

## Product

ZarabicSchool is a single-academy Arabic and Quran learning platform. It supports Admin, Supervisor, Teacher, Student and Guardian roles, scheduled Zoom-link lessons, teacher reports, explicit attendance, learner credits, billing and operational dashboards. The project is intended to deliver the academy's system first; multi-academy SaaS work remains out of scope.

The current approved work scope adds a free-trial lesson workflow, trial completion and attendance, trial management and conversion tracking, and improvements to Admin, Supervisor, Teacher, Student and Guardian experiences. It also includes verification of the committed overtime removal and Supervisor Zoom alerts, cross-product UI quality, responsive layouts, accessibility, Arabic RTL / English LTR, performance and operational efficiency.

## Approach

Extend the existing Next.js App Router, server-side role checks, Prisma models, scheduling/report/attendance flows, shared dashboard components and `next-intl` messages. Deliver small vertical slices, preserving the existing security and accounting boundaries. Use the existing Stitch design export as a visual reference only; reuse its tokens through the shipped components rather than importing its standalone HTML.

Do not create a parallel trial subsystem or redesign authentication without a demonstrated need and explicit approval. The historical no-trial decision is superseded by the approved 2026-11-30 trial rules. Use the original repository checkout as the active workspace; do not create another worktree.

## Goals

- Add an auditable trial lifecycle using existing scheduling, reporting and attendance concepts wherever the approved rules permit.
- Improve role dashboards with actionable, role-safe information and direct links to existing work surfaces.
- Retain the platform's existing Arabic/English localization, RTL/LTR behavior, server-side authorization and academy scoping.
- Improve usability on mobile and with assistive technology; measure performance before optimizing.
- Preserve existing data, append-only financial history and unrelated in-progress work.

## Non-goals and hard exclusions

- No OTP implementation and no authentication redesign.
- No new teacher incentives and no overtime compensation.
- No Codex usage and no Antigravity delegation.
- No destructive database migrations, production data modifications or production deployment.
- No remote push without approval.
- No Zoom API, attendance inference from Zoom, embedded Zoom, recordings, multi-academy SaaS, or new dependency unless separately approved.
- No undocumented eligibility, payment, attendance, conversion, notification or retention policy.

## Success criteria

The work is complete only when the approved trial rules are implemented and covered at the relevant boundaries; existing role dashboards have the approved actions and permissions; screens behave correctly in Arabic RTL and English LTR at mobile and desktop sizes; accessibility and failure states are checked; targeted tests and required project checks pass after the owner authorizes the test loop; and the final diff and documentation are reviewed. The Supervisor must never receive financial fields.

## Source of truth

For detailed requirements and existing decisions, follow `../CONTEXT.md`, `../INSTRUCTIONS.md` and the phase specifications linked from `README.md`. This summary does not supersede them except for the dated trial-scope addendum recorded in `../CONTEXT.md` and `DECISIONS.md`.
