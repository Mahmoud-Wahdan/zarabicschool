# Deferred dashboard improvements

**Status: Recorded on 2026-11-29 for future work. Implementation is deferred.**

## Teacher | My Day

- Show the next class with the student, subject, time in the teacher's timezone, Zoom join action, and the latest approved homework for quick preparation.
- List classes awaiting a report and reports returned for revision. Show the revision reason and link directly to the relevant report.
- Save report drafts automatically so the teacher can resume after a connection drop or accidental page close.
- Show the teacher's own earnings by class, including amounts pending approval, credited amounts, and payouts. Let the teacher raise a question from the relevant entry.
- Open rescheduling and technical issue requests from a class and show the academy's response and request status.

## Supervisor | Daily Operations

- Surface upcoming classes missing a Zoom link, overdue teacher reports, and pending rescheduling requests.
- Link each item to the action that resolves it, such as adding a Zoom link or opening a report or request.
- Keep this dashboard operational. Supervisor data access follows the existing role permissions and excludes financial fields.

## Admin | Academy Dashboard

- Surface overdue invoices, students nearing the end of their lesson credits, and teacher earnings ready for payout.
- Link each item to the relevant renewal, invoice, or payroll detail so the Admin can act on it.
- Show actionable WhatsApp delivery failures where the system has a recorded delivery status.

## Admin and Supervisor | Session history

- From the class details, show who changed the scheduled time or Zoom link, who reviewed the report, and the recorded WhatsApp notification status.
- Respect the academy boundary and role permissions when displaying session events and notification statuses.

## Student and Guardian | Next steps

- Put the next class, homework, and remaining lesson credits together in one view, per child for guardians.
- Follow the existing rules for who can access invoices and payments.

## Proposed order

1. Start with the Supervisor's Daily Operations view and prioritize upcoming classes missing a Zoom link.
2. Add the Admin's renewal, invoice, and payroll follow-up views.
3. In the Teacher view, start with the next class and reports requiring action. The remaining teacher, student, guardian, and shared session-history work can be planned in a later pass.
