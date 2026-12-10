---
target: teacher experience
total_score: 17
max_score: 40
na_heuristics: 
p0_count: 4
p1_count: 2
target_identity: "file:G:\\programming\\zarabicschool\\webapp\\app\\[locale]\\teacher"
timestamp: 2026-12-09T20-00-34Z
slug: webapp-app-locale-teacher
---
# Teacher experience critique (2026-12-09)
Method: dual-agent (A design review, B detector + live overlay), plus direct browser walk-through on a production build with a disposable local DB.
Full report: https://claude.ai/artifact/F6uHVzqesRb89qB6fZRKfR (147 findings T-001..T-147).

Heuristics: 17/40 (Poor). 1:2 2:1 3:2 4:1 5:2 6:2 7:2 8:2 9:1 10:2.

Priority issues:
- [P0] Join / Write report not primary: dashboard money first; schedule cards lead with disabled Write report; live join is a 28px Zoom chip. (layout, distill)
- [P0] Money not exact on screen: Earned this month 350 vs Session pay credited December 825; payroll 670px wide at 390; E£/£E. (adapt, clarify)
- [P0] Report form: no session date; preset irreversible attendance; generic bottom error; English file input. (harden, clarify)
- [P0] One language at a time broken: mixed numerals, bidi-scrambled calendar ranges, English browser text, mm/dd/yyyy. (harden, typeset)
- [P1] Many names / many copies: nav vs titles, 4 wordings per status, three calendars, overlapping attendance/history/indicators. (clarify, shape)
- [P1] Rate-limit returns raw English JSON page; ~28 requests per dashboard visit. (harden, optimize)
Detector: source scan 0 (undercount); overlay: real low-contrast language switch (locale-switcher.tsx:18 class conflict), Inter advisory, nested-cards style signal, 1 false positive.
