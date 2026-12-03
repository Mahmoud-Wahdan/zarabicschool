# Google acquisition specification

Help an adult learner or guardian find the public trial page, choose the correct language and submit a preferred time. Marketing measures accepted public leads. Operations records confirmed schedules, attendance and verified first payments separately.

## Source baseline

The locale layout loads an optional GTM container. The proxy sets connection policy. The public application form pushes generate_lead after HTTP 201 for non-teacher applications. That condition also covers ordinary enrollment. Inspect the trial intent and API response before configuring a trial goal. Existing lib/seo.ts, app/sitemap.ts and app/robots.ts cover public metadata, language alternates and crawling. Google account configuration, campaigns and index coverage require separate verification.

## Measurement contract

| Event | Trigger | Use |
|---|---|---|
| page_view | Consented public page view, once per actual navigation | Compare landing sessions by locale and channel |
| trial_cta_click | Public trial CTA activation | Find losses between landing and application |
| trial_form_start | First interaction with the trial form | Measure form starts |
| generate_lead | The server confirms a newly created public non-teacher application | Set lead_type to free_trial only for explicit trial intent, otherwise registration. Derive trial_lead_created in GA4 and import that single conversion action into Ads. |
| Confirmed class, approved attendance, verified first subscription payment | Authoritative operational record | Internal aggregate metrics. Any future paid attribution needs a separately authorized linkage design. |

Allow only locale, enumerated page_kind, lead_type and CTA placement in custom events. Use approved campaign codes. Sanitize location, referrer and page title, including query strings. Inspect automatic form and history events. Exclude names, age, contact details, free text, child/account/invoice identifiers, meeting links and form values. Choose one producer for page views. Never emit a second client-side copy of the GA4-derived event.

Use Basic Consent Mode as the proposed starting design. Default analytics_storage, ad_storage, ad_user_data and ad_personalization to denied. Separate analytics and advertising choices from application consent. Support refusal and withdrawal in both languages. Leave personalization, remarketing audiences and Enhanced Conversions disabled. Load tags only on approved public routes following the relevant consent. Prevent queued pre-consent events from being replayed. Leaving public pages for login, a dashboard or payment must end the lifetime of any already-loaded tag. Use synthetic IDs locally.

Compare sessions reaching landing, form start and accepted trial lead, segmented by locale, session source/medium and campaign. Show reporting interval, timezone and denominator. Cost per attributed trial lead uses spend and attributed leads over compatible windows. Display unavailable for a zero denominator. Consent and blocking affect coverage.

## Search and campaigns

Start with existing Arabic and English public landing pages. Use a descriptive title, description and H1, explain who the class serves and how staff confirm the requested time, and link to the form in the same language. Create a dedicated page only for a distinct useful intent. Use self-canonical URLs, reciprocal ar/en alternates and x-default. Include eligible public HTTP 200 URLs in the sitemap. Protect private routes with authentication. Check internal links, mobile performance and rendered HTML. With separate access, verify Search Console ownership, submit the sitemap, inspect URLs and review impressions and clicks per page/language.

Prepare separate Arabic and English Search campaigns with language-specific landing URLs. Group Arabic learning and trial-lesson intent separately. Candidate phrase/exact terms include “online Arabic trial lesson” and “درس عربي تجريبي”. Review employment negatives such as “teacher jobs” and “وظائف”. English draft: “Request an Arabic Trial Lesson” / “Tell us your preferred time. Our team will confirm your lesson.” Arabic draft: “اطلب حصة عربية تجريبية” / “اختر الوقت المناسب لك وسيتواصل فريق الأكاديمية لتأكيد الموعد”. Validate the complete responsive search ad assets and length limits before handoff. Use one primary accepted-trial-lead action. Leave clicks and form starts diagnostic. Target adult decision makers. Do not upload student lists. The owner chooses markets, dates, budget, currency and account before launch.

[Google consent documentation](https://support.google.com/analytics/answer/10000067) · [Analytics data safeguards](https://support.google.com/analytics/answer/6004245) · [Sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) · [Ads conversion goals](https://support.google.com/google-ads/answer/10995103)
