# Quran/Arabic Academy Platforms, Tutoring Marketplaces, and Multi-Tenant Academy SaaS Administration

Research date: 2026-12-09. Most sources are vendor marketing pages, help centers, or App Store listings, so feature claims are self-reported unless noted. The ZarabicSchool baseline (subjects, assignments, per-session reports with homework/attachments, monthly reports, evaluations, free trials, academy settings incl. brand name, tenant isolation, step-up auth, idle timeout, security log, five roles) comes from the assignment brief and was not re-verified in code.

## Q1. Quran/Arabic-specific features competitors offer (hifz, muraja'ah, tajweed, audio, ijazah, levels, female teachers, prayer/Ramadan scheduling)

### Takeaway
The Quran-specific products differ from generic tutoring mainly in four ways. They track memorization against Quran structure (surah, ayah, juz, page). They separate new memorization (sabaq) from revision (muraja'ah). They mark mistakes on the mushaf itself. They use AI recitation checking between lessons, with a teacher still in the loop. ZarabicSchool's free-text session reports (remark, summary, homework) almost certainly lack this structured, Quran-indexed data model.

### Cited Findings
**Hifz progress tracking (structured)**
- QuranRecord (iOS, 2025 listing) logs daily recitations. Management, teachers and parents can view records by month, chapter, juz, recitation method and class, and teachers see only their assigned class. — [QuranRecord App Store](https://apps.apple.com/ca/app/quranrecord/id6751930130)
- Sabaq (built for Hifz schools) has a juz-bar tracker showing which portions of each juz have been recited, plus per-student progress recording by teachers. — [Sabaq App Store](https://apps.apple.com/ly/app/sabaq/id1568365115)
- Nahjuna (a cloud system for Quran schools) offers an interactive digital mushaf for marking mistakes, real-time progress tracking, mistake-pattern analysis by surah and juz, and payment-status tracking. — [App Store listing id6758346850](https://apps.apple.com/app/id6758346850) (summarized via search snippet, not fetched in full)
- Qaf School App (free Islamic school system, DEV article, date shown only as "May 7", year not stated): homework is assigned by surah with all 114 preloaded. Homework types are New Memorization, Revision, Arabic, Islamic Studies and Other. Teachers can attach reference audio to homework. Tracking granularity is surah-level only, with no ayah, page or juz tracking described. — [DEV Community](https://dev.to/yelnady/we-built-a-free-islamic-school-management-system-heres-everything-it-does-4lg1)
- Hifz Track: teachers and directors create, update and delete assessments, and parents view progress and acknowledge each assessment. — [Hifz Track App Store](https://apps.apple.com/us/app/hifz-track/id1525085161)
- Noon Quran Schools Manager is an open-source WordPress plugin for tahfeez centers covering daily attendance and recitation tracking for students, parents and teachers. — [WordPress.org](https://wordpress.org/plugins/?p=376941)

**Mistake tagging on the mushaf, and teacher feedback**
- Qupil (live Quran tutoring app, v3.5.x, Nov–Dec 2026) lets students review their tajweed mistakes on a personal mushaf after each session and read detailed teacher evaluations. It offers three modes: Tadabbur (self-paced), Halakat (live, audio-only group recitation with real-time correction) and Private 1:1 with ijazah-certified tutors. It also has family accounts, leaderboards, rewards and referral rewards. The listing does not mention gender matching. — [Qupil App Store](https://apps.apple.com/app/id1625563168)
- One Quran LMS app "marks the location of mistakes on Quran page," and teachers append written and verbal comments to those marks. — [App Store id1436430931](https://apps.apple.com/app/id1436430931) (from search snippet)

**AI recitation checking (Tarteel and others)**
- Tarteel Premium offers live memorization mistake detection. The learner hides the verses and recites from memory, and the AI flags word-level errors, skipped words and incorrect tashkeel. It keeps a log of past errors to show weak spots, and a strict "Don't progress until mistake is fixed" mode. Pricing in the US store is $12.99/month or $99/year. — [Tarteel App Store](https://apps.apple.com/us/app/tarteel-%D8%AA%D8%B1%D8%AA%D9%8A%D9%84-ai-quran/id1391009396)
- User reviews of Tarteel's accuracy conflict. One says it does not recognize harakat, another says it detects most mistakes "even some with harakat (not tajweed though)", and a third complains of too many undeserved errors. Users have also asked for monthly mistake reports, which appears not to exist yet. — [Tarteel App Store](https://apps.apple.com/us/app/tarteel-%D8%AA%D8%B1%D8%AA%D9%8A%D9%84-ai-quran/id1391009396)
- Retain Quran says it does not currently detect tashkeel-level errors or tajweed precision. It offers daily targets and organized revision. — [Retain Quran App Store](https://apps.apple.com/us/app/-/id1624792039)
- QariAI uses spaced repetition: it tracks words a student often misses and schedules them for review. It says explicitly that it "does not replace a qualified teacher — it fills the gap between lessons." — [QariAI Google Play](https://play.google.com/store/apps/details?id=app.qari.ai)
- Qara'a lists daily revision (murajaah) with feedback from certified ustadz. — [Qara'a App Store](https://apps.apple.com/vc/app/qaraa-1-learn-quran/id1520521429)

**Levels, ijazah, female teachers (academy offerings)**
- Noorani Qaida is commonly taught as 17 chapters in stages. Quran Sheikh's beginner level is chapters 1–6, and Quran Ayat says the 17 chapters are split into 3 levels and take 1 to 6 months. — [Quran Sheikh Noorani Qaida](https://www.quransheikh.com/noorani-qaida/); [Quran Ayat](https://quranayat.com/course/quran-classes-for-ladies)
- Quran Sheikh markets a 3-level online ijazah program. Other providers offer ijazah in "Quran Recitation" and/or "Quran Memorization". — [Quran Sheikh Ijazah](https://quransheikh.com/ijazah-online-course/); [ijaazah.com](https://ijaazah.com/learn-quran-online-female-teacher-usa-canada/)
- Academies sell female-teacher tracks as separate products ("Quran Classes for Ladies", "Hifz Classes for Ladies"), staffed by "qualified and certified female quran teachers". — [Quran Sheikh Ladies](https://www.quransheikh.com/courses/quran-classes-for-ladies/); [Quran Sheikh Hifz Ladies](https://www.quransheikh.com/courses/hifz-classes-for-ladies/); [Almuhammadi Academy](https://almuhammadiacademy.com/online-quran-classes-for-ladiesfemale-quran-teacher/)

**Gamification and parent engagement in Quran school apps**
- Qaf School App gives 0–5 stars per homework submission, five trophy tiers (Bronze to Diamond), and monthly and semester leaderboards. Parents get push notifications for attendance and homework, can submit absence requests, see payment status, and message staff. It also has a daily 3 PM reminder for pending submissions, substitute-teacher requests, and a "Start New Year" re-enrollment tool. — [DEV Community](https://dev.to/yelnady/we-built-a-free-islamic-school-management-system-heres-everything-it-does-4lg1)

**Prayer-time and Ramadan scheduling**
- I found no online Quran academy software that offers prayer-time-aware or Ramadan-specific scheduling. The closest evidence is from universities in the Gulf. UDST Qatar publishes shortened Ramadan timetables with a fixed Dhuhr prayer break (12:20–12:40), and UAEU publishes separate Ramadan class schedules for spring 2025 and 2026. — [UDST Ramadan 2023](https://www.udst.edu.qa/sites/default/files/2023-03/Ramadan2023ScheduleCalendar.pdf); [UDST simplified](https://udst.edu.qa/sites/default/files/2024-12/Ramadan%20Schedule%20-%20Simplified.pdf); [UAEU 2026](https://uaeu.ac.ae/en/dvcsae/registration/pdfs/class-schedule-during-ramadan-spring-2026.pdf)
- Academies advertise "flexible schedules" only, with no published prayer-aware logic. — [Al-Rahman Quran Academy](https://alrahmanquranacademy.odoo.com/); [Al-Quranlearners](https://sites.google.com/view/al-quranlearners/classesfee)

### Inferences
- **Biggest gap, a structured Quran progress model.** ZarabicSchool would need per-student records of sabaq (new), sabqi (recent revision) and manzil (long-term revision), indexed by surah, ayah range, page and juz. From those, a juz heatmap or progress bar could be shown to the student, guardian and supervisor. Competitors (Sabaq, QuranRecord, Nahjuna) make this the core screen. ZarabicSchool's free-text "summary/homework" cannot produce that view.
- **Mistake taxonomy.** Session reports could tag mistakes by ayah with a type (forgotten word, wrong harakah, tajweed rule such as madd, ghunnah or qalqalah, or a stop/start error). Aggregated over time, these tags would give "weak spots" analytics. Tarteel users asking for monthly mistake reports suggests this is unmet demand. ZarabicSchool's existing monthly reports could be generated from the tags automatically.
- **Revision scheduling.** Spaced-repetition muraja'ah plans (QariAI, Retain) could be assigned by the teacher and auto-generated, for example "revise juz 29 this week".
- **Recitation audio as homework.** ZarabicSchool already handles recitation audio on applications. Extending it to student homework submissions, with teacher timestamped feedback or an approve/redo decision, plus reference audio attached by the teacher (as Qaf does), is a low-cost step.
- **Levels and certificates.** A configurable level path per academy (Noorani Qaida chapters 1–17, then Tajweed, then Nazira, then Hifz by juz) with milestone certificates and ijazah tracking (sanad chain, examiner, date) would match how academies market themselves.
- **Teacher gender preference.** Female-teacher matching is a standard product line. A teacher gender field plus a student or guardian preference that the assignment and trial flows enforce would fit ZarabicSchool's trial-to-assignment workflow.
- **Prayer-aware and Ramadan scheduling is unclaimed.** Blocking slots around local prayer times (from the timezone and location ZarabicSchool already stores) and adding a Ramadan timetable mode (shortened sessions, shifted hours) appears to be differentiating, since no competitor evidence was found.

### Gaps
- Could not verify Bayyinah TV, Studio Arabiya, Quranic (getquranic.com), QuranReflect or Quran.com feature sets in depth, as they were not fetched within the call budget.
- No independent accuracy benchmarks for AI recitation tools were found, only conflicting user reviews.
- No source found for Quran academy software that matches teachers by gender automatically. This appears to be handled manually by academies.

## Q2. Marketplace learner-facing UX patterns (Preply, italki, Cambly)

### Takeaway
Engagement is driven by subscriptions tied to one teacher, AI lesson summaries that turn into personal practice (vocabulary, flashcards, exercises), and trust signals in teacher profiles (video, reviews, a "Super Tutor" badge). All three major marketplaces shipped AI post-lesson features in 2024–2025.

### Cited Findings
- Preply subscriptions are with one tutor. A fixed number of lessons is charged automatically every 28 days, and lessons can be scheduled any time, even beyond the current cycle. Standalone lesson packs are not offered. — [Preply Help: subscriptions](https://help.preply.com/en/articles/4966680-how-does-my-preply-subscription-work)
- italki, a competitor, criticizes the model: unused credits expire within the billing cycle, which costs more for irregular learners. This is a competitor's view. — [italki blog](https://www.italki.com/en/blog/preply-spanish-review)
- Preply AI lesson insights (updated 2 Oct 2025) cover a quick summary, mistakes with corrections from the learner's own lesson, vocabulary (new words, synonyms), grammar, speaking speed and pronunciation, and personalized exercises generated from mistakes. They are built on OpenAI LLMs and quality-checked against expert-labeled datasets and LLM evaluators. Specific tutor controls and opt-out mechanisms are not described. — [Preply blog](https://preply.com/en/blog/part-ii-how-preply-uses-ai-to-give-you-personalized-lesson-insights)
- Preply markets personalized vocabulary lists, chat with the tutor, and progress tests between lessons. — [What is Preply](https://preply.com/en/blog/what-is-preply)
- italki Smart Lessons auto-generate a summary and practice set on each lesson's detail page. They require the italki Classroom, audio recording enabled in privacy settings, and a teacher who offers the tools. italki Plus ($5.99/mo, or $4.99/mo yearly) adds error corrections, AI roleplay, AI flashcards, AI homework and AI learning progress. — [italki Smart Lessons](https://www.italki.com/en/smart-lessons); [italki Plus](https://www.italki.com/en/plus)
- Cambly records lessons for rewatching and provides AI lesson summaries. It is piloting a feature where tutor feedback powers a short AI voice-practice activity between lessons, available only to a small group of Pro students. — [Cambly AI support article](https://support.cambly.com/hc/en-us/articles/25429180057229-AI-at-Cambly); [Cambly PR Newswire](https://prnewswire.com/news-releases/with-millions-of-data-points-about-how-people-learn-english-cambly-reimagines-the-learning-experience-using-world-class-tutors-ai-powered-features-302266081.html)
- Preply Super Tutor status gives a badge, a learner filter, and a 15% higher chance of trial bookings. One version of the criteria was at least 40 lessons, a rating of 4.8 or above, at most 5% trial cancellations or reschedules, and at most 10% for other lessons. The criteria have changed over time. — [Preply Help: Super Tutor](https://help.preply.com/en/articles/6359318-how-to-become-a-super-tutor); [newer version](https://help.preply.com/en/articles/11105977-how-to-become-a-super-tutor)
- Preply trials are 25 or 50 minutes. Sources conflict on whether trials are free or refundable (a 2021 review says a full refund or tutor switch is possible, while other reviews say trials are charged). — [Preply how it works](https://preply.com/en/how-it-works); [TopTenReviews 2021 (older)](https://www.toptenreviews.com/preply-review)
- Profiles typically include an intro video, resume, availability schedule and reviews, and learners can message before booking. — [GoStudent comparison](https://insights.gostudent.org/en/preply-vs-superprof-comparison)
- Unverified user allegation: Preply blocks negative reviews. — [Trustpilot](https://www.trustpilot.com/review/preply.com?page=7)

### Inferences
- ZarabicSchool's per-session report already holds the raw material (summary, homework). An opt-in AI step could turn the teacher's notes, or later the recitation audio, into a student and guardian recap plus practice items (vocabulary flashcards for Arabic, ayah lists to revise for Quran). Consent and recording must be explicit, as italki requires audio recording to be enabled.
- Learner-facing gaps likely include a personal vocabulary list for Arabic learners, a progress timeline for students and guardians, teacher profile pages (video, credentials, ijazah, gender), and post-session ratings that feed teacher quality KPIs. An internal "excellent teacher" badge could use Super-Tutor-style criteria (cancellation rate, rating, report submission on time).
- Subscription mechanics: a "monthly package with N sessions and rollover rules" fits academy billing, but ZarabicSchool's current invoice and payroll rules should not be altered without owner decisions (per repo rules).

### Gaps
- Did not verify Verbling or AmazingTalker features.
- No public engagement or retention metrics attributable to specific features, beyond Preply's self-reported "3x faster" claim from its own study (learners with 24+ lessons over 12 weeks). — [Preply blog](https://preply.com/en/blog/what-is-preply)

## Q3. Multi-tenant academy SaaS administration (onboarding, white-label, roles, multi-branch, export, audit, analytics)

### Takeaway
Mature tutoring SaaS products expose per-tenant (branch) branding: logo, theme or colors, subdomain or custom domain, renamed terminology and email templates. They offer role- or record-type permissions, a master account with consolidated multi-branch stats, an action-history audit log, custom exports and APIs, and settings hubs with role-based onboarding instructions. Deep custom-role builders are less common than marketing implies.

### Cited Findings
**TutorCruncher**
- A "Branch" is the unit of tenant isolation. Data, settings, branding, currencies, payment processors and users are scoped per branch, and the API filters every request to the integration's branch. — [TutorCruncher llms-full.txt](https://tutorcruncher.com/llms-full.txt)
- Every meaningful action is recorded in an audit log ("Action history"). It offers GDPR full data export and erasure tools, custom exports, BigQuery export and a REST API. — [TutorCruncher llms-full.txt](https://tutorcruncher.com/llms-full.txt)
- It white-labels with your branding and a custom domain, with custom theming and custom CSS. Lesson reports, automatic reminders and whiteboard integration live in one calendar. Its Bobbin lesson platform offers lesson auto-transcription. — [TutorCruncher features](https://tutorcruncher.com/features); [customization](https://tutorcruncher.com/features/customization)
- Pricing: Pay-as-you-go from $30/month plus 1% of revenue, Startup at 0.65% of revenue, Enterprise custom. A reviewer complaint: there is no feature to track tutors who submit lesson reports late. — [Capterra](https://www.capterra.com/p/145838/TutorCruncher/)

**Teachworks**
- Customization covers a logo on the login page and invoices, company name in the nav, a custom subdomain (no fully custom domain mentioned), a styleable remote login form, customizable notification templates with lead times and sender address, and renaming of "lessons/students/teachers" terminology. — [Teachworks customize](https://teachworks.com/features/customize)
- Multi-location works either as locations in one account or as a master account over independent branch accounts, each with its own managers, teachers, students and billing. It provides consolidated statistics and account switching, supports franchises, and syncs multiple branches to one QuickBooks account. — [Teachworks multiple branches](https://teachworks.com/features/multiple-branches); [Teachworks blog 2025-04](https://blog.teachworks.com/2025/04/stay-organized-with-teachworks-location-management-features/)
- Permissions are described as "basic" by a competitor (LessonLoop). — [LessonLoop](https://lessonloop-cx8.pages.dev/blog/best-software-music-academies)

**Wise (wise.live), settings guide dated 22 Apr 2026**
- There are 14 admin settings areas: Institute Settings, Look and Feel (Theme Studio with 8 themes), Onboarding Instructions (role-based welcome notes for learners, parents, tutors and admins), Sessions, AI Settings, AI apps (MCP) toggles per role, Student Settings (device limits), Instructor Settings (edit limits, payouts), Chats permissions by role, Registration Form Settings (signup forms and contracts), Notifications, Payments, Leaderboard and Gamification, and Developer Settings. — [Wise settings guide](https://www.wise.live/blog/wise-settings-guide/)
- AI Settings cover AI quizzes and revision cards, automated session titles, summary visibility (for example "Admins Only"), and custom summary prompts, which can be set at course level. Each institute gets a unique domain that can be linked to a custom business domain. — [Wise settings guide](https://www.wise.live/blog/wise-settings-guide/)
- Wise offers white-labeled iOS and Android apps. A G2 reviewer wishes white-labelling "worked better". — [Wise UK](https://www.wise.live/uk/); [G2](https://www.g2.com/products/wise-online-teaching-platform/reviews)

**Teachmint / Classe365**
- Teachmint offers custom roles with permissions and management of multiple school branches from one dashboard with central data visualization. — [Teachmint user management](https://teachmint.com/features/user-management)
- Classe365 offers custom permission roles, "live logs" for monitoring system activity, and an Insights and Analytics module. — [Classe365 admin docs](https://docs.classe365.com/en/collections/3971270-administration); [Capterra](https://capterra.com/p/135075/Classe365/)
- Schoolites, a third-party school platform, describes branch scoping where a branch principal sees only their branch while a CFO sees a consolidated, drill-down view, plus a full audit trail and 2FA for admins. — [Schoolites](https://schoolites.com/services/admin-management)

### Inferences
- What ZarabicSchool likely lacks relative to these products:
  - Branding is limited to the brand name. Missing: logo, color theme, per-academy subdomain or custom domain, branded email and WhatsApp templates, and a logo on invoices and certificates.
  - Configurable terminology or labels per academy (e.g., "halaqa" vs "class").
  - A guided tenant onboarding wizard (academy profile, timezone, subjects, levels, first teacher invite, pricing) with role-based welcome instructions, as in Wise.
  - Custom roles or fine-grained permission toggles beyond the fixed five roles, at minimum per-capability toggles for Supervisor.
  - A tenant-facing audit log ("action history" of who changed what). Its existing security log may cover authentication events only, which is worth verifying.
  - Data export: CSV per entity, GDPR-style full tenant export, and an API.
  - Multi-branch or a super-admin consolidated view, if an owner runs several academies.
  - Operational KPIs: a lesson-report late-submission tracker (a gap TutorCruncher reviewers named), teacher utilization, attendance and no-show rates, trial-to-paid conversion, retention cohorts, and revenue per teacher. Revenue KPIs must respect the rule that Supervisor surfaces stay finance-free.
- AI settings per tenant (who can see AI summaries, custom prompts) are a pattern to copy if AI summaries are added, as they give admins control and help with privacy.

### Gaps
- Kajabi and Thinkific white-label and custom-domain details were not fetched.
- No vendor published concrete KPI definitions (utilization, revenue per teacher, cohorts). These are inferred as standard, not cited.
- Teachmint and Classe365 audit-log depth and consolidated analytics were not confirmed from primary docs.

## Q4. AI features being adopted (summaries, recitation scoring, auto-scheduling)

### Takeaway
AI lesson summaries plus auto-generated practice are now standard at Preply, italki, Cambly and Wise (2024–2026). AI recitation mistake detection is mainstream for consumers (Tarteel and many clones) but weak on tajweed and harakat, and positioned as a between-lesson aid. I found no evidence of AI auto-scheduling in these tutoring products.

### Cited Findings
- Preply: LLM (OpenAI) lesson insights and personalized exercises (Oct 2025). — [Preply blog](https://preply.com/en/blog/part-ii-how-preply-uses-ai-to-give-you-personalized-lesson-insights); [OpenAI customer story](https://openai.com/index/preply)
- italki: Smart Lessons summaries and practice, and Plus AI homework, flashcards and progress. — [italki Smart Lessons](https://www.italki.com/en/smart-lessons)
- Cambly: AI summaries and a piloted tutor-feedback-driven AI voice practice. — [Cambly support](https://support.cambly.com/hc/en-us/articles/25429180057229-AI-at-Cambly)
- Wise: AI session summaries with admin visibility control and custom prompts, AI quizzes and revision cards, and MCP "AI apps" toggles per role (Apr 2026). — [Wise settings guide](https://www.wise.live/blog/wise-settings-guide/)
- TutorCruncher Bobbin: lesson auto-transcription. — [TutorCruncher llms-full.txt](https://tutorcruncher.com/llms-full.txt)
- Brighterly (kids' tutoring) announced AI lesson summaries (press release, 2 Apr 2026). — [Fortune press release](https://fortune.com/press-releases/brighterly-ai-lesson-summaries-forgotten-lesson-2026-04-02/)
- Quran AI: Tarteel (word-level mistakes, tashkeel, history log), QariAI (spaced repetition of missed words), Retain Quran (no tajweed detection), plus new 2025–2026 entrants such as Qiraa "AI Quran Teacher" and "Hifz AI". — [Tarteel](https://apps.apple.com/us/app/tarteel-%D8%AA%D8%B1%D8%AA%D9%8A%D9%84-ai-quran/id1391009396); [QariAI](https://play.google.com/store/apps/details?id=app.qari.ai); [Retain Quran](https://apps.apple.com/us/app/-/id1624792039); [Qiraa](https://apps.apple.com/app/id6778522659); [Hifz AI](https://apps.apple.com/app/id6748984824)

### Inferences
- For ZarabicSchool, the cheapest high-value AI addition is a summary and parent-friendly recap from the teacher's own report text in Arabic and English. No audio processing is needed, and admins would control visibility as Wise does.
- AI recitation scoring should be positioned as teacher-assist: it pre-flags possible mistakes on submitted recitation audio for the teacher to confirm. Tajweed accuracy is unproven across vendors.
- Rule-based smart scheduling (teacher availability, student timezone, prayer windows, Ramadan mode) is likely more valuable and safer than "AI scheduling". No competitor evidence of either was found.

### Gaps
- No source found for AI auto-scheduling in tutoring or academy SaaS.
- No privacy or consent details from Preply. italki requires opt-in audio recording. Egyptian data-protection implications were not researched.
