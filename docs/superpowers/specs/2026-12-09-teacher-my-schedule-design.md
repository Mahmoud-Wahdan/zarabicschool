# Teacher My Schedule and student session history (design)

Approved by the owner on 2026-12-09 ("Correction to My Schedule Redesign — Final Approved Requirements"). Display and
navigation only: no attendance, payroll, credit, expiry, rescheduling or compensation rule changes; no migration.

## My Schedule — `/[locale]/teacher/sessions`

- Default view: **Today's Classes / حصص اليوم** and **Tomorrow's Classes / حصص الغد** in the teacher's time zone.
  The former "All sessions" list (7 days back … 30 days ahead) is removed from the page; no record is deleted.
- Compact GET filter: Date, Student (only students the teacher has had sessions with), Search, and Reset (shown when a
  filter is active; returns to Today/Tomorrow). A date shows that local day, any day; the Student filter narrows
  either view.
- The teacher's own requests list stays below (it is a request list, not a session list).

## Session card (shared)

`app/_components/sessions/teacher-session-card.tsx`. Per roster row: student name, trial/makeup badge, **View**
(→ the student's history), and the existing report action. Then date/time (12-hour), subject, duration chip, status
chip (Scheduled = info, Completed = success, Missed = danger, Cancelled = neutral, ended-awaiting-reports = pending),
missed reason, the existing Zoom join link, and the existing request/change-request forms under "More actions".

## Student session history — `/[locale]/teacher/students/[studentId]/sessions`

- Server-enforced access: 404 unless the student shares at least one session with the signed-in teacher in the
  academy; only that student's roster row is loaded (never another student's name or report action).
- Tabs Upcoming (not yet ended, soonest first) / Previous (ended, most recent first); Date (that local day) and Status
  filters; 20 per page; Back to My Schedule.
- Regular, trial (roster row has a trial booking) and makeup (`replacementForSessionId` set) sessions, with the same
  card and actions.

Data layer: `webapp/lib/sessions/teacher-schedule.ts`. Tests: `tests/teacher-schedule.test.ts`,
`tests/teacher-schedule-pages.test.tsx`.
