# Billing, Lesson Packages, Payments and Teacher Payroll in Tutoring SaaS (MENA/Egypt angle)

Research date: 2026-12-09. Sources are mostly vendor help centers and blogs, plus Paymob developer docs, CBE/NTRA figures and tax advisories. Older items are dated inline. Target context: ZarabicSchool already has prepaid packages (append-only ledger), pay-per-session, monthly/annual plans, Paymob card and recurring payments, 7-day payment links, refunds, a renewal grace period, low-credit notices, invoices, exchange rates, hourly teacher rates with history, a payroll ledger with adjustments and disbursements, earnings inquiries, and group-pay policies.

## Q1. How do leading tutoring platforms handle packages, subscriptions, pay-per-lesson, family balances, auto-invoicing, autopay, reminders/dunning, late fees, discounts, credit expiry?

### Takeaway
Market leaders treat billing as a **per-family account balance** (ledger) with configurable per-family invoice cadence, optional autopay on saved cards, automated reminders and optional automatic late fees. Packages and subscriptions are usually modelled as **credits that top up a client balance**, which invoiced lessons then draw down. Dunning in these tools is basic: reminder emails, plus card fallback in Teachworks. None of the help pages I found documented smart retries, sibling-discount automation or package expiry.

### Cited Findings
**Teachworks**
- Prepaid packages are tracked by lesson or by hour. The balance can become available when the invoice containing the package is approved or when it is paid. A Package Balances table flags clients who need to "top up" or who have scheduled more than their credits cover — [Teachworks package balances](https://intercom.help/teachworks-e2d272c6e669/en/articles/15074742-tracking-package-balances); [Package billing method](https://intercom.help/teachworks-e2d272c6e669/en/articles/15657071-package-billing-method); [Package Purchases add-on](https://www.teachworks.com/addons/package-purchases)
- The Invoice AutoPay add-on queues an invoice for Stripe payment as soon as it is approved. It charges the default card first. If that card is declined, it retries on each other saved card until one succeeds or none remain. Admins can cancel autopay per invoice, and disabling the add-on cancels all pending autopay payments — [Teachworks Invoice AutoPay add-on](https://intercom.help/teachworks-e2d272c6e669/en/articles/15668706-invoice-autopay-add-on)
- Reminders (April 2025 blog):
  - An automatic "Invoice Due Reminder" goes out when an invoice becomes due, and staff can send bulk reminders manually from the Invoices table.
  - The Custom Invoice Emails add-on supports a reminder series, for example a follow-up one week after non-payment and then a "final notice before lessons are discontinued".
  - "Show Unpaid Invoices" adds the client's oldest three overdue invoices to the bottom of any invoice they view.
  - Source: [Teachworks blog 2025-04](https://blog.teachworks.com/2025/04/simple-teachworks-tools-to-encourage-timely-invoice-payments/)

**TutorBird**
- Families can have different automatic invoice settings, for example one family invoiced every 6 weeks and another monthly. Billing can be per lesson, per month or hourly. Cash and cheque payments are recorded manually on the Family Account — [TutorBird Flexible Invoicing](https://gettingstarted.tutorbird.com/invoicing/); [Automatic Invoicing](https://www.tutorbird.com/?p=15935)
- Lesson packages (announced as beta; date unclear, possibly older) are sold as a set value of *time* that families can apply to private or group lessons. Usage is tracked automatically and packages can be saved as templates — [TutorBird blog](https://www.tutorbird.com/?p=80100) (from a search snippet; general availability not confirmed)
- Auto-Pay was introduced as a beta in an older (circa 2016) post — [TutorBird Auto-Pay](https://www.tutorbird.com/?p=18883)
- A sibling discount is marketed as "simple" on the invoicing side. I found no automation details — [TutorBird](https://www.tutorbird.com/?p=5201)

**My Music Staff** (same company as TutorBird)
- Automatic late fees are optional and off by default. They charge a percentage or a flat fee to the Family Account the day after the due date. A configurable grace period in days can delay the fee, for example 7 days. Invoices without a due date get no fee, and admins can remove or adjust an individual fee — [My Music Staff "Better Late Than Never"](https://www.mymusicstaff.com/?p=32645)
- Auto-Pay charges the payment method on file when invoices are sent. Families can enable or disable it themselves in the portal. An older (circa 2016) post said it was Stripe-only and US-only at launch — [MMS Auto-Pay](https://mymusicstaff.com/?p=22255); [MMS Getting Started](https://www.mymusicstaff.com/?p=68092)
- Missed lessons are handled with make-up credits that students can use from the portal, or by carrying the lesson cost forward. Prepaid packages are possible, but staff confirmed that package discounts must be applied manually to the Family Account — [MMS blog](https://www.mymusicstaff.com/?p=24495); [MMS invoices](https://www.mymusicstaff.com/invoices-payments/)

**TutorCruncher**
- Subscriptions generate either **Credit Request Items**, which top up the client balance so that later lesson invoices deduct from it (prepay), or **Ad Hoc Charges**, which are a flat monthly fee that adds no credit, like a gym membership — [TutorCruncher Ad hoc vs Credit Request subscriptions](https://help.tutorcruncher.com/en/articles/14183078-ad-hoc-charges-vs-credit-request-items-subscriptions)
- Pending credit requests are auto-charge requests that sit in a **deferral period**, a window in which the client can review and dispute the charge before it is taken. Split payments do not work with credit requests — [Raised credit requests](https://help.tutorcruncher.com/en/articles/8233288-raised-credit-requests); [Working with credit requests](https://help.tutorcruncher.com/en/articles/4843288-working-with-credit-requests)
- Ad hoc charges cover non-lesson items such as registration fees, consultation fees and tutor travel. They can be linked to a job or lesson. A negative tutor-side amount is deducted from the tutor's next payment order — [Ad hoc charges](https://help.tutorcruncher.com/en/articles/8228146-ad-hoc-charges)

**Generic and other**
- A coaching-billing comparison (not tutoring-specific) describes failed installments retried every 5 days, up to twice per cycle, with the missed amount then rolled into the next cycle — [simply.coach](https://simply.coach/blog/recurring-billing-for-coaching-packages/)

### Inferences
- ZarabicSchool's append-only ledger already matches the "family balance" model. The likely gaps are:
  1. a **household/guardian-level consolidated balance and statement** across siblings (TutorBird/MMS "Family Account");
  2. **automatic late fees with a grace period**, toggleable per tenant;
  3. a **multi-step reminder sequence** with templates (due, +7 days, final notice before suspension);
  4. **"show older unpaid invoices" on each invoice**;
  5. a **dispute/deferral window** before auto-charging a top-up (TutorCruncher);
  6. **non-lesson ad hoc charges** (registration or material fees) that can also produce teacher-side adjustments;
  7. **sibling/multi-lesson discount rules**, which even the incumbents mostly handle manually, so this could differentiate ZarabicSchool;
  8. **make-up credits** that are separate from paid credits;
  9. **package templates** and package value measured in *time* rather than lesson count.
- Teachworks' fallback across multiple saved cards is a cheap dunning win once Paymob card tokens exist.

### Gaps
- **Fons and Classe365:** I found no help-center documentation on packages, autopay or dunning. The searches returned unrelated platforms.
- **Credit expiry:** No help page documents package or credit expiry rules for these vendors.
- **Gift cards, coupons and prorating:** These were not documented in the sources I found.
- **Current state of TutorBird/MMS autopay:** The autopay posts are from around 2016. Current geographic availability is not confirmed.

## Q2. How do these platforms handle teacher payroll: pay rates, group rules, reports, payouts, approvals and self-service?

### Takeaway
The standard pattern is a **rate-resolution hierarchy**:
- service-level wage → tutor-profile fallback → experience tiers → per-category overrides (per-hour, per-attendee, fixed bonus)
- separate non-teaching hourly pay
- payroll entries generated automatically from attended lessons
- in TutorCruncher, **automated payouts linked to client payment**

### Cited Findings
- **Teachworks wage resolution:**
  - Wage type is set on each employee profile ("Lesson Wage Type") and can use the service-list hourly wage.
  - "Profile Wage Fallback" applies the profile's "Lesson Hourly Wage" when the service wage is 0.
  - **Wage Tiers** (enabled under Wage & Cost Settings) let the same service pay different rates by experience tier.
  - A separate "Non-Teaching Hourly Wage" covers admin or meeting time.
  - Payments are recorded through a form and appear in the Employee Hours table.
  - Sources: [Wage tiers](https://intercom.help/teachworks-e2d272c6e669/en/articles/14689593-wage-tiers); [Profile wage fallback](https://intercom.help/teachworks-e2d272c6e669/en/articles/11472248-profile-wage-fallback); [Calculating/recording teacher payments](https://intercom.help/teachworks-e2d272c6e669/en/articles/11472249-calculating-recording-teacher-payments); [Hours & earnings tutorial](https://teachworks.com/tutorials/hours-earnings)
- **TutorBird:**
  - Payroll entries are created automatically from scheduled lessons and tied to attendance.
  - Defaults can be overridden per teacher and per Event Category, with a "Basic Increase" (fixed add-on), per-hour pay, or **per-attendee pay** (example: $5 per student for group lessons).
  - Different teachers can have different group rates (example: $15/hr vs $16/hr).
  - Source: [TutorBird Payroll Improvements](https://www.tutorbird.com/?p=16021)
- **TutorCruncher Automated Payouts:** For each eligible lesson on an invoice, the system creates linked tutor **Payment Orders**. When the client pays through Stripe, the tutor's payment order is marked paid automatically ("pay your tutors without running payroll") — [Automated payouts guide (US)](https://help.tutorcruncher.com/en/articles/14809058-automated-payouts-guide-us); [TutorCruncher Billing & Payroll](https://tutorcruncher.com/features/billing-and-payroll); [Split payments](https://tutorcruncher.com/split-payments-details)

### Inferences
- ZarabicSchool has hourly rates with history, group-pay policies, a ledger and disbursements. Likely gaps:
  1. **rate overrides per service/course type and per experience tier**, beyond a single hourly rate per teacher;
  2. a **per-attendee group formula** with min/max caps (check whether the existing group-pay policies already cover this);
  3. **non-teaching pay** for meetings, training and evaluations;
  4. a **payroll-run approval workflow** (draft → reviewed → approved → disbursed, with lock);
  5. **"pay when paid" linkage**, where a teacher's line becomes payable only once the student's invoice is collected (useful for pay-per-session);
  6. a **teacher earnings statement export** (PDF/CSV per period) and a projected earnings view for scheduled lessons.
- Because Egyptian teachers are often contractors paid by wallet or InstaPay, **bulk payouts via Paymob disbursements or wallet transfer** would replace manual disbursement entry. Paymob markets "send funds to vendors and employees", but I found no details (see Gaps).

### Gaps
- I could not access the Teachworks payroll collection index (HTTP 401) to check for approval workflows or tutor-portal earnings views.
- No source described a formal payroll approval workflow at any vendor.
- **Paymob payouts/disbursement API:** Details were not found in the portions of the developer docs I read.

## Q3. Egypt/MENA: Paymob capabilities, consumer preferences, FX/USD for diaspora, e-receipt obligations

### Takeaway
Paymob covers almost every Egyptian rail ZarabicSchool needs beyond cards:
- mobile wallets (Vodafone Cash etc.)
- cash at kiosks via a reference number
- bank installments and many BNPLs (valU, Souhoola, Aman, Sympl, etc.)
- Apple Pay
- QuickLink/PayMe payment links
- saved cards and MOTO
- subscriptions with failed-payment retries

Instant transfers (InstaPay) and wallets dominate Egyptian digital consumer payments, so card-only checkout leaves conversion behind. Education was brought into the ETA **B2C e-receipt** mandate starting July 2024, and VAT exemption does not remove the e-receipt duty.

### Cited Findings
**Paymob (official developer docs)**
- **Cards:** Visa, Mastercard and Amex (Amex conditional in Egypt). Cards support 3DS, MOTO, card-on-file, auth/capture and void — [Paymob cards](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/cards-all-regions.md)
- **Mobile wallets in Egypt:** Vodafone Cash, Orange Cash, e& money, WE Pay and bank wallets — [Paymob mobile wallets](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/mobile-wallets-egy-ksa.md)
- **Kiosk (Egypt only):** The customer gets a reference and pays cash at a kiosk. **Kiosk payments cannot be refunded** — [Paymob docs index](https://developers.paymob.com/paymob-docs/llms.txt); [Kiosk](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/kiosk-egy.md)
- **Bank installments and BNPL:** Bank installment plans are available in Egypt. BNPL providers in Egypt include valU, Souhoola, Aman Installments, MOGO, Sympl, Halan, Klivvr, Forsa, Contact, TRU, Seven, Mylo and Premium. Seven and Premium support full refunds only — [Bank installments](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/bank-installments-egy.md); [BNPLs](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/bnpls-egy-ksa-uae.md)
- **Apple Pay and Google Pay:** Apple Pay is available in Egypt (live only, with domain verification). Google Pay is **not** available in Egypt (KSA and UAE only) — [Apple Pay](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/apple-pay-all-regions.md); [Google Pay](https://developers.paymob.com/paymob-docs/payments-and-features/payment-methods/google-pay-ksa-uae.md)
- **Payment links:**
  - QuickLink links can be shared on WhatsApp, social media, email or QR code. The merchant sets amount, currency and customer details, can cancel unpaid links, and can create links via API.
  - PayMe is a permanent, reusable link (live only). Its SMS sharing works only for Egyptian numbers.
  - Sources: [Payment links](https://developers.paymob.com/paymob-docs/integration-paths/no-code/payment-links.md); [PayMe](https://developers.paymob.com/paymob-docs/integration-paths/no-code/payme.md)
- **Subscriptions:** A plan defines the amount, interval and rules. It "Supports fixed amounts, custom intervals, and retries for failed payments." The portion of the docs I read did not specify webhook or suspend/resume details — [Paymob subscriptions](https://developers.paymob.com/paymob-docs/payments-and-features/core-features/subscriptions.md)
- **Refunds:** Full or partial, up to the original amount, for every method except Kiosk. Timing depends on the method and the issuing bank — [Paymob refund](https://developers.paymob.com/paymob-docs/payments-and-features/managing-payments/refund.md)
- **Split payments:** "Split Amount" divides one amount among parties, and "Split Payment" lets up to 3 cards fund one payment — [Paymob features overview](https://developers.paymob.com/paymob-docs/payments-and-features/overview.md)
- **InstaPay through Paymob:** Not confirmed. A WooCommerce listing marks it "launching soon" (undated) — [WooCommerce Paymob](https://woocommerce.com/products/paymob/)
- **Example of wallet subscriptions in Egypt:** Paymob and Shahid enabled subscription payments through e-wallets, with Vodafone Cash as the exclusive telco wallet — [The Paypers](https://thepaypers.com/payments/news/paymob-and-shahid-expand-vod-digital-payments-in-egypt)

**Egyptian consumer payment landscape (official CBE/NTRA figures via press)**
- **InstaPay, June 2025:** More than 16M users, more than 1.1B transactions, EGP 2.4trn. Total e-wallets numbered 55.5M, with 1.4B transactions worth more than EGP 1.8trn by June 2025. Financial inclusion was 76.3% — [Daily News Egypt 2025-11-17](https://www.dailynewsegypt.com/2025/11/17/cbes-digital-transformation-push-lifts-financial-inclusion-to-76-3-in-june-2025-assistant-governor/)
- **InstaPay fee:** A 0.1% fee was introduced in April 2025 with no significant drop in adoption — [Zawya](https://www.zawya.com/en/economy/north-africa/egypt-instapay-turns-profitable-a-year-after-transfer-fee-rollout-rt18pyrt)
- **Telecom wallets, Q2 2025 (NTRA):** 46.3M active wallets, 718M transactions, EGP 943bn. InstaPay bank-to-wallet transfers made up 65% of cash-in, against 22% for cash deposits — [NTRA Q2 2025](https://www.tra.gov.eg/en/ntra-issues-q2-2025-report-on-the-usage-indicators-of-mobile-wallets-operated-by-telecom-companies/)
- **Telecom wallets, H1 2026:** 2.22B transactions (+62% YoY), EGP 2.96trn and 57.01M wallets. InstaPay supplied 78% of wallet deposits — [Zawya](https://www.zawya.com/en/business/fintech/egypts-mobile-wallet-transactions-rise-62-in-h1-2026-ntra-513794)
- **Instant Payment Network, 2026:** 1.47B transactions worth EGP 4.33trn in Q2 2026 — [Ahram](https://english.ahram.org.eg/News/577944.aspx). A different report gives about EGP 7trn and more than 2.4B transactions through September 2026 — [Ahram](https://english.ahram.org.eg/News/581997.aspx). The scope differs between the two reports; verify before quoting.
- **Fawry:** About 100,000 payment points, from an older (2021) blog with no primary source — [Shuttle Global](https://www.shuttleglobal.com/blog/the-most-popular-payment-methods-in-egypt/). dLocal lists Fawry as a cash ticket method for Egypt — [dLocal Egypt](https://docs.dlocal.com/docs/egypt)

**Tax: ETA e-receipt and e-invoice**
- The e-receipt rollout reached a phase starting 2024-07-15 whose first sub-phase covered **education, including schools, universities and educational centers** — [Daftra hub](https://www.daftra.com/en/hub/egypt-electronic-receipt). Daftra's timeline has inconsistencies, so confirm against the ETA lists.
- ETA Resolution 281/2025 requires the taxpayers it lists to issue B2C e-receipts from 2025-09-15 (the eighth sub-phase of the second stage) — [KPMG 2025-07](https://kpmg.com/us/en/taxnewsflash/news/2025/07/tnf-egypt-new-taxpayers-required-to-comply-with-mandate-to-issue-electronic-receipts-for-b2c-transactions.html); [Comarch](https://www.comarch.com/trade-and-services/data-management/legal-regulation-changes/egypt-expands-e-receipt-requirements-for-b2c-transactions-from-september-2025/); [Sovos](https://sovos.com/regulatory-updates/global-vat/egypt-tax-authority-extends-e-receipt-obligations-for-b2c-transactions/)
- Exempt and zero-rated supplies are **not** exempt from e-invoicing — [Avalara](https://www.avalara.com/us/en/vatlive/country-guides/africa-and-middle-east/egypt-vat/egyptian-e-invoicing.html)

### Inferences
- **Highest-value additions to ZarabicSchool's payments:**
  1. Expose Paymob **mobile wallets** and **kiosk (cash reference)** at checkout and on the 7-day payment links.
  2. Offer **valU/bank installments** for annual plans and large packages. Annual Quran/Arabic plans are a natural BNPL fit.
  3. Add **Apple Pay** for diaspora iOS users.
  4. Add a **manual "InstaPay transfer + receipt upload + admin verification" flow**, since many Egyptian academies collect this way informally and Paymob's InstaPay support is unconfirmed.
- **Recurring billing is effectively card-only:** Wallet, kiosk and BNPL are one-off rails, so recurring subscriptions only work for card holders. Everyone else needs **link-based renewal reminders**. The existing 7-day links and grace period fit this; adding an **automatic resend schedule** would strengthen them.
- **Refund policy:** Because kiosk payments cannot be refunded, policy and UI should route those refunds to ledger credit or a manual wallet payout.
- **Diaspora:** Show USD/GBP/EUR prices with a **tenant-configured price list per currency** rather than a live FX conversion, so prices stay stable and attractive (for example $X/month). Charge in the settlement currency Paymob supports for that merchant; multi-currency support was not confirmed in the docs I read. Record the FX rate on each invoice, which the existing exchange rates partly cover.
- **Compliance:** An Egypt-registered academy may need to issue **ETA e-receipts** (B2C) or e-invoices (B2B/corporate sponsors). Likely gaps: e-receipt fields (tax registration number, UUID and QR from ETA submission), an integration hook or export to an ETA-certified provider, and sequential receipt numbering per tenant. Each tenant's obligation depends on whether it appears on the ETA lists.

### Gaps
- No primary source for Egypt's cash, card and wallet split in e-commerce, or for cash-on-delivery share.
- Whether InstaPay or "Pay with InstaPay" is available as a Paymob checkout method today.
- Paymob USD/multi-currency settlement and the disbursement/payout API.
- The VAT status of online Quran/Arabic tutoring in Egypt (exempt vs 14% standard), and how cross-border sales to diaspora students are treated. No authoritative source found; professional tax advice is needed.
- Fawry direct integration: Paymob does not list it as its own method, so it would need a separate integration.

## Q4. Quantified claims: dunning/autopay recovery, churn from subscriptions vs packages

### Takeaway
Credible published recovery benchmarks are about **27–29% median recovery of failed recurring charges**. Optimized retry timing adds roughly 10–20 percentage points, according to Recurly. Vendor marketing figures are higher but use different definitions. I found no rigorous data comparing churn under subscriptions with churn under packages for tutoring.

### Cited Findings
- Recurly documentation gives an industry median of about 27% dunning recovery (invoices paid ÷ invoices entering dunning). It names dunning window length and retry cadence as the biggest levers — [Recurly dunning benchmarks](https://docs.recurly.com/recurly-subscriptions/docs/dunning-benchmarks)
- Recurly (April 2026) says retries informed by network data improve recovery by 10–20 percentage points over single-merchant retry logic — [Recurly blog 2026-04-30](https://recurly.com/blog/failed-payment-recovery-data-based-strategy/)
- Baremetrics (Q3 2026 index) reports a 29.4% median share of attempted failed charges recovered — [Baremetrics](https://baremetrics.com/blog/subscription-payment-recovery-benchmarks)
- A third-party roundup attributes a 47.6% median to Recurly, which I could not verify. It also notes that vendor definitions vary widely — [Orb](https://www.withorb.com/blog/dunning-failed-payment-recovery-statistics)
- Stripe says Smart Retries recovered $9 for every $1 customers spend on Billing (a vendor claim). Its default is up to 8 retries within 2 weeks — [Stripe engineering blog](https://stripe.com/blog/how-we-built-it-smart-retries); [Stripe docs](https://docs.stripe.com/billing/revenue-recovery/smart-retries)
- AdaptedMind, an edtech company, attributes 5–10% of its revenue to payments recovered with Stripe (vendor case study) — [Stripe customer story](https://stripe.com/en-cn/customers/adaptedmind)

### Inferences
- In a Paymob subscription stack, it is worth building **app-level dunning**:
  - a retry schedule (Paymob subscriptions support retries; tune the window to about 7–14 days, matching the existing grace period);
  - a reminder email or WhatsApp at each failure with a one-click payment link that accepts wallet, kiosk or another card;
  - card-update prompts;
  - suspension only after the window closes.
- Applying a roughly 27–29% median recovery rate to failed renewals is a reasonable planning baseline. Egyptian card decline rates and Paymob retry efficacy are unknown, so this is only an estimate.

### Gaps
- No public data on churn under subscriptions vs prepaid packages for tutoring or language schools.
- No Paymob- or Egypt-specific figures on recurring decline rates or recovery.
- No quantified data on how much autopay adoption improves on-time payment in tutoring SaaS. Vendors make only qualitative claims.
