# Scheduling, Rescheduling/Makeup, Cancellation and Attendance in Tutoring/Lesson-Management SaaS

Research date: 2026-12-09. Sources are mostly vendor help centers, vendor blogs and review aggregators. Vendor marketing claims are flagged. Several primary help pages could not be fetched: Pike13 was blocked, the TutorCruncher attendance article returned 404, and no official My Music Staff or Fons help article came up. Those gaps are noted below.

ZarabicSchool baseline (from the brief): recurring series, rescheduling within a 1-month window, makeups linked to absences with protected credit, teacher/student attendance plus corrections, auto-MISSED, join window, T-120 reminders, teacher late-start alerts, session change requests.

---

## 1. Recurring lessons, availability, self-booking/self-rescheduling, open slots, timezone and calendar sync

### Takeaway
By 2025 the leading tools let students book and reschedule themselves against the teacher's live availability. This replaces manually published "open slots". It comes with business rules (buffer time, blocked dates, the cancellation policy) and two-way personal calendar sync that blocks busy times. A combined "cancel → credit issued automatically → pick a new time" step is now the standard UX.

### Cited Findings
- TutorBird (blog post dated 4 June 2025): students can "book their own lessons directly from the Student Portal" based on real-time availability. Bookings use the student's default category, lesson length and price. Cancellation policies, buffer time and blocked dates still apply. Two-way calendar sync makes personal events block availability without showing their details. The post presents availability-based booking as the replacement for scheduling open lesson slots — [TutorBird blog](https://www.tutorbird.com/?p=76588)
- TutorBird: when a student cancels, a "Reschedule" option appears. If the cancellation policy issues make-up credits, the credit is issued automatically and the student picks a new time in the same flow. Parents/students need Student Portal access — [TutorBird blog](https://www.tutorbird.com/?p=76588)
- Older TutorBird model (still documented): tutors create "open lesson slots" that students register for through the portal, including self-registering for make-up lessons — [TutorBird Getting Started: Calendar](https://gettingstarted.tutorbird.com/calendar/)
- My Music Staff runs on the same platform family as TutorBird. Studio-facing portal guides tell families to book make-ups by picking an available make-up slot on the portal calendar — [Waterview Music portal guide (MMS studio)](https://waterviewmusic.mymusicstaff.com/Portal-Guides)
- Wise (wise.live) markets automated booking, real-time availability, multi-timezone support, conflict detection and two-way calendar sync (vendor marketing) — [Wise tutor scheduling](https://www.wise.live/tutor-scheduling-software/)
- Wise: "Let families easily reschedule sessions or book makeups through their own portal, while enforcing your specific cancellation windows and policies automatically" (vendor) — [Wise in-person tutoring](https://www.wise.live/in-person-tutoring/)
- Duet: students can cancel their own lessons. If they cancel before the deadline they are marked absent and can schedule a make-up without contacting the teacher, and the teacher is notified of the cancellation and any make-up booked — [Duet help](https://intercom.help/duet-partner/en/articles/5826227-how-do-i-customize-the-cancellation-policy-settings-in-duet)
- Opus1 (vendor founder article): parents cancel and rebook make-ups online within policy. Other students can claim the freed openings, which "keeps teacher schedules full". A student can make up the lesson with a different instructor if the primary teacher is unavailable — [Opus1](https://opus1.io/resources/navigating-make-up-lessons-in-music-schools-how-automation-unlocks-growth/)
- A TutorCruncher reviewer running a fully virtual business with independent tutors said the lack of effective calendar sync makes many scheduling and availability features get in the way — [GetApp TutorCruncher](https://www.getapp.com/education-childcare-software/a/tutorcruncher/)

### Inferences
- Likely ZarabicSchool gaps:
  - Student/guardian **self-service** rescheduling against live teacher availability. The current "session change requests" look approval-based.
  - **Two-way Google/Outlook calendar sync** for teachers, so external busy events block slots.
  - **Buffer time** between lessons and **blocked dates** (holidays, Ramadan schedule changes).
  - **Freed-slot reuse**: a cancelled slot becomes bookable by other students for makeups.
  - **Cross-teacher makeups**: a substitute teacher when the primary teacher is unavailable.
- For a MENA/Zoom academy where students live abroad (diaspora), dual-timezone display and availability stored in the teacher's own zone are table stakes. Wise markets this, but I did not verify how it works.

### Gaps
- I could not verify current Teachworks, Fons, Classe365 or TutorCruncher self-booking behaviour from primary docs. The Fons search returned nothing relevant.
- No vendor documented waitlists for 1:1 slots. Opus1's "others claim openings" is the closest pattern, and Opus1's own article does not mention waitlists.
- I found no primary documentation on timezone edge cases such as DST shifts in recurring series.

---

## 2. Makeup credits/tokens, late-cancellation policies (cutoffs, fees, forfeits)

### Takeaway
The dominant model is a configurable **cancellation-policy engine**: a cutoff relative to lesson start, with different outcomes before and after it (credit issued vs. lesson billed/forfeited). Credits are **valued in minutes**, carry an **expiry**, can be **capped per term**, are tracked by status (Active/Used/Expired) and show up in reports. A 24-hour cutoff is by far the most common. Some teachers reject makeups entirely in favour of fixed tuition.

### Cited Findings
- My Music Staff default (as quoted in a search summary from MMS studio pages; no official article found): a cancellation before the deadline just removes the student from the lesson. After the deadline, attendance becomes "Absent, No Make-Up" and the student is billed. Teachers can override. Unscheduled credits expire once a day at midnight local time — summarised from [Waterview Music MMS portal guide](https://waterviewmusic.mymusicstaff.com/Portal-Guides) / [Melody Makers make-up policy](https://melodymakers.mymusicstaff.com/Make-up-Lesson-Policy) (treat as secondary)
- Studio policy examples on MMS: credits valid 365 days at one studio and 30 days at another. One studio caps make-ups at 2 per term (exception for prolonged medical conditions). Same-day cancellations get a credit only for a true emergency — [Melody Makers](https://melodymakers.mymusicstaff.com/Make-up-Lesson-Policy); [Jam School](https://jamschool.mymusicstaff.com/CANCELLATION-POLICY); [Woodwind Institute](https://woodwindinstitute.mymusicstaff.com/POLICIES)
- TutorBird: make-up credits are enabled **per lesson category**. A credit is worth the original lesson length (30-min lesson → 30 minutes of make-up time). A "Make-Up Credit Report" shows when credits were issued and used — [TutorBird Getting Started](https://gettingstarted.tutorbird.com/calendar/); [TutorBird blog](https://www.tutorbird.com/?p=4620)
- Duet: the cancellation deadline can be set before *or after* lesson time. An option automatically charges for late cancellations. Credit validity is configurable from 1 to 12 months. Staff set attendance (e.g. cancelled) and tick a box to issue a credit. Credits are listed as Active/Used/Expired — [Duet cancellation settings](https://intercom.help/duet-partner/en/articles/5826227-how-do-i-customize-the-cancellation-policy-settings-in-duet); [Duet make-up credits](https://intercom.help/duet-partner/en/articles/5677113-how-do-i-create-and-use-make-up-lesson-credits-in-duet); [Duet manage credits](https://intercom.help/duet-partner/en/articles/5677251-how-do-i-manage-make-up-lesson-credits)
- Teachworks: the "Customer Cancellations Add-on" lets customers cancel with a **cut-off time**, and the admin chooses which status applies before vs. after the cutoff — [Teachworks blog, May 2024](https://blog.teachworks.com/2024/05/stay-organized-with-custom-lesson-statuses/)
- Opus1: one bulk configuration covers credit return rules, credit caps and rebooking windows across the whole catalog, with automatic cancellation notifications to families and staff. A policy should answer five questions: notice required, credit type, credit cap, expiry, and first rebooking timing. Typical notice for a full credit is 24–48h. The page date (2023) conflicts with its "2026" title — [Opus1 policy guide](https://opus1.io/resources/how-to-set-music-school-cancellation-policies-in-2026/)
- Wise: credits are deducted automatically for completed sessions, either per session or by scheduled duration (not actual duration). A setting controls whether a missed session still deducts a credit even if the instructor never started it. Renewal reminders go out when credits run out — [Wise settings guide](https://www.wise.live/blog/wise-settings-guide/)
- TakeLessons (older marketplace): 24h notice required to cancel/reschedule — [TakeLessons policy](https://docs.microsoft.com/en-us/takelessons/student-support/our-policies/what-is-your-lesson-cancellation-policy)
- Counter-trend: some teachers move to a no-makeup policy with yearly tuition and report that clients accepted it "without a murmur". NAMM ran a session on a studio that eliminated makeups entirely — [ComposeCreate](https://composecreate.com/how-to-move-to-a-no-makeups-piano-policy/); [NAMM](https://www.namm.org/makeup-lessons-solved)

### Inferences
- ZarabicSchool already protects makeup credit. It likely lacks these:
  1. A **tenant-configurable policy engine**: cutoff hours, the outcome before vs. after the cutoff (credit / bill / forfeit), an optional late-cancel fee, and an emergency override with a reason.
  2. **Credit expiry** plus a **per-period cap**, with a status ledger (Active/Used/Expired) and an expiry reminder before forfeit.
  3. **Minute-valued credits**, so a 60-min lesson can become two 30-min makeups.
  4. A **makeup credit report**.
  5. A choice of **policy per package/category** (e.g. trial vs. paid package vs. group).
- Its fixed 1-month reschedule window is effectively a hard-coded expiry. Making it a per-tenant setting matches the market (Duet: 1–12 months).
- Wise's "deduct on missed even if teacher never started" toggle is a useful explicit guard for the teacher-no-show case.

### Gaps
- I could not access an official My Music Staff help article for the exact default policy semantics. The "Absent, No Make-Up" default comes via secondary summary.
- I found no hard data on what share of businesses charge late-cancel fees vs. forfeit.

---

## 3. Attendance statuses and how they drive billing and teacher pay

### Takeaway
Attendance status is the **billing and payroll switch**. Each status deterministically sets the student charge and the teacher wage. Vendors extend this with custom statuses that map onto a small set of core statuses, so finance logic stays consistent.

### Cited Findings
- Teachworks core statuses: Scheduled, Attended, Cancelled (enough notice → student cost set to zero; wage set to zero when cancelled from the teacher account), Missed (insufficient or no notice → cost and wage stay at the original amount, admin can adjust). Users without permission cannot edit cost/wage, which are set automatically on submit — [Teachworks lesson statuses](https://intercom.help/teachworks-e2d272c6e669/en/articles/11472096-lesson-statuses); [Teachworks cancelling lessons](https://intercom.help/teachworks-e2d272c6e669/en/articles/11472113-cancelling-lessons)
- Teachworks Custom Lesson Statuses add-on: custom statuses (examples given: make-up lessons, tutor absences) map to Scheduled/Attended/Missed/Cancelled, so pricing and wages stay consistent. A custom status mapped to Cancelled zeroes cost and wage — [Teachworks blog 2024](https://blog.teachworks.com/2024/05/stay-organized-with-custom-lesson-statuses/); [add-on page](https://teachworks.com/addons/custom-lesson-statuses)
- Teachworks also offers an "Enhanced Lesson Completion" add-on (details not fetched) — [Teachworks help](https://intercom.help/teachworks-e2d272c6e669/en/articles/11472413-enhanced-lesson-completion-add-on)
- TutorBird attendance options combine attendance with a billing and credit outcome, e.g. "Absent, Bill & Give Make-Up Credit" and "Tutor Absent, Bill & Give Make-Up Credit" (student billed, makes up later at no extra charge) — [TutorBird Getting Started](https://gettingstarted.tutorbird.com/calendar/)
- Wise: attendance is captured automatically via "1-click start" of online sessions (G2 description, secondary) — [G2 Wise](https://www.g2.com/products/wise-app-wise/discuss)

### Inferences
- ZarabicSchool has teacher/student attendance plus corrections. The market pattern it likely lacks is a **single status matrix**: each status (present, late, absent-notified, absent-no-notice/late-cancel, teacher-absent, technical-issue, cancelled-by-academy) explicitly defines student-credit consumption, makeup eligibility and teacher pay. Admins would get **custom statuses mapped to core ones**, so they can add labels such as "internet outage" or "Eid holiday" without touching payroll logic. That matters because AGENTS.md forbids altering working payroll structures.
- A distinct **"Late" status** (attended but started late) feeding teacher-quality metrics would build on the existing late-start alerts.
- Locking cost/wage fields on the status by role (Teachworks pattern) fits the "Supervisor surfaces finance-free" rule.

### Gaps
- The TutorCruncher attendance article returned 404, so I could not document its "cancelled but chargeable" logic.
- Classe365, Fons and Lessonspace had no relevant primary documentation in my searches.

---

## 4. Automation: reminders, auto-marking, no-show handling, rules engines

### Takeaway
Automation clusters around four things: (a) policy-driven auto-outcomes on cancel (credit/bill), (b) auto-deduction of package credits on completion, (c) multi-channel reminders (email/SMS/WhatsApp) at 24h and 2h, and (d) automatic attendance from online-session join data. Quantified no-show claims come almost entirely from vendors.

### Cited Findings
- TutorBird/Duet/MMS: the outcome of a cancellation (credit issued or lesson billed) is applied automatically from the policy relative to the cutoff — [TutorBird blog](https://www.tutorbird.com/?p=76588); [Duet](https://intercom.help/duet-partner/en/articles/5826227-how-do-i-customize-the-cancellation-policy-settings-in-duet)
- Wise: auto credit deduction, renewal reminders when credits are exhausted, and reminders via email/WhatsApp/SMS before sessions — [Wise settings guide](https://www.wise.live/blog/wise-settings-guide/); [Wise](https://www.wise.live/tutor-scheduling-software/)
- Pike13 supports automatically issued make-up passes (article title confirms the feature; the page could not be fetched) — [Pike13 help](https://help.pike13.com/hc/en-us/articles/360049907171-How-can-I-have-make-up-passes-issued-automatically-to-clients)
- Opus1: automated late-cancellation enforcement, credit caps and automatic notifications — [Opus1](https://opus1.io/resources/navigating-make-up-lessons-in-music-schools-how-automation-unlocks-growth/)

### Inferences
- ZarabicSchool has T-120 (2h) reminders only. The common pattern is **two-stage reminders (24h + 2h)**, ideally **WhatsApp with confirm/reschedule reply buttons**. That fits MENA, and the repo already has an OpenWA bridge.
- Likely missing:
  - Auto-issue or auto-deny makeup by policy.
  - **Low-balance/renewal reminders** for prepaid packages.
  - **Credit-expiry warnings**.
  - Auto-attendance from Zoom participant data (join/leave timestamps via Zoom webhooks), to complement manual marking.

### Gaps
- I found no documentation of a general "rules engine" (if X then Y) in these tutoring tools. Automation is fixed per feature.

---

## 5. User reviews: praise and complaints

### Takeaway
Reviewers praise scheduling and reminders. The recurring complaints are calendar-sync gaps, setup complexity, manual credit tracking in weaker tools, and teacher availability limiting makeups. Review samples for some products are tiny.

### Cited Findings
- TutorCruncher: Capterra 4.6 (246 reviews). Pros include "reminders and follow up" and scheduling. Cons include a long admin learning curve for settings/scheduling/workflows. G2 4.3 from only 7 reviews — [Capterra](https://www.capterra.com/p/145838/TutorCruncher/reviews/); [G2](https://www.g2.com/products/tutorcruncher)
- TutorCruncher complaint: no effective calendar sync for independent tutors with separate calendars — [GetApp](https://www.getapp.com/education-childcare-software/a/tutorcruncher/)
- Teachworks G2 4.8 from 8 reviews (too small to compare) — [G2 search result via TutorCruncher comparison](https://www.g2.com/products/tutorcruncher)
- Many teachers are unhappy with their makeup policy, and makeups are among the biggest operational burdens — [ComposeCreate](https://composecreate.com/to-give-or-not-give-makeup-lessons/); [Opus1](https://opus1.io/resources/navigating-make-up-lessons-in-music-schools-how-automation-unlocks-growth/)
- Independent teachers have limited availability for makeups when schedules are full — [Duet blog](https://www.duetpartner.com/blog/managing-lesson-cancellations-a-guide-for-private-music-teachers)
- Weakest products require typing credits in by hand — [GetApp resources](https://www.getapp.com/resources/music-school-software-features/)

### Inferences
- Makeup **capacity** is the real constraint. Pooling makeups across teachers (or dedicated makeup slots/teachers) addresses a pain point that pure credit tracking does not.

### Gaps
- No Reddit threads surfaced (r/tutoring, r/musicteachers) in my searches, so real user sentiment beyond aggregators is unverified.

---

## 6. Quantified claims on admin time / no-show reduction

### Takeaway
The only numbers are vendor claims or come from healthcare. The direction (reminders reduce no-shows) is well supported. The tutoring-specific magnitudes are unverified.

### Cited Findings
- EZ Texting (vendor): enrichment-centre no-shows of 15–25% drop to 5–10% with automated 24h + 2h reminders and reschedule-by-text — [EZ Texting](https://www.eztexting.com/use-cases/education/enrichment)
- Tutoring-centre attendance rose from 79% to 94% in six weeks after adding reminders (unattributed vendor testimonial) — [AppointmentReminder](https://appointmentreminder.com/industries/education)
- CDC-hosted review (primary care, not education): 7 of 9 studies found text reminders significantly improved attendance — [CDC stacks](https://stacks.cdc.gov/view/cdc/114987/cdc_114987_DS1.pdf)
- Opus1 (vendor, self-reported): growth from about 400 to 1,400 active students by Feb 2024, attributed to streamlined rescheduling. No admin-time figure — [Opus1](https://opus1.io/resources/navigating-make-up-lessons-in-music-schools-how-automation-unlocks-growth/)

### Inferences
- The most evidence-backed low-cost addition is a **24h reminder with one-tap confirm/reschedule** on top of the existing T-120. ZarabicSchool should measure its own baseline no-show rate before and after, rather than rely on vendor percentages.

### Gaps
- I found no independent, education-specific study quantifying admin-time savings from self-service rescheduling.
