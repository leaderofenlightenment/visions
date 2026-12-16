# VISIONS OS rollout

OS replaces the earlier welcome-credit and retired Eden offer instructions. Free members use the Framework, bonus at 21 saved core answers, daily plans, knowledge tools and manual. Copying a skill prompt never calls a provider. Free Nexus chat requires a verified account and a connected personal model. Writing by hand requires no API key. The managed router rejects free accounts even if an older database still reports unused welcome credits.

Expansion Codex uses the existing annual_333 entitlement. Keep old course seats and referral grants. New annual access includes the course, advanced templates, expansions and managed Coach. Payment for services alone does not create an annual entitlement. Confirm any bundles separately. The private artifact library still has its separate provider setup.

## Before enabling a build

1. Use a staging Supabase project with prior migrations installed. Review and apply supabase/migrations/20261215140000_os_journal.sql followed by supabase/migrations/20261215150000_framework_tiers.sql. The second migration restricts changes outside the 21 core fields to Expansion Codex members. Then apply supabase/migrations/20261215160000_relationship_journal.sql to allow the private journal slot. Apply supabase/migrations/20261216110000_monthly_plans.sql last to enable month and week saves. The first adds two tables and a write guard for expansion answers. Back up first. Existing records stay intact. Test expired membership and concurrent saves before rollout.
2. Preserve existing Supabase, service-role and server encryption keys. APP_ENCRYPTION_KEY must remain the same 64 hex characters across releases. Do not regenerate it on a project containing encrypted records. Guest mode cannot test account storage.
3. Check sign-up, email confirmation, three answers, reload, daily save, draft editing, private export, help requests and a second account. Check the 21-field book unlock and a pre-existing course seat. Check iOS Safari and Chrome on physical devices and inspect memory while scrolling. Test actual AI provider models, rate limits and costs with a controlled account before advertising generation.
4. Run docs/os-metrics.sql privately to check activation and repeat saves. Dates can be backfilled. Multiple saved dates do not establish retention. Do not count referrals or test users as sales. Compare cohort returns and interview consenting testers before scaling.
5. Assign an operator to review os_requests and match owner_id against authenticated accounts privately. Verify identity and purchase receipts. Track decisions in a restricted support system. After resolution remove that request from the queue so another of the same kind can be opened. Never delete account records just because a request exists. Handle storage objects, third parties, export before removal, billing and backup retention separately. No email is sent automatically.

## Commercial and privacy review

Set VISIONS_OPERATOR and VISIONS_SUPPORT_EMAIL as shown in .env.example. VISIONS is the supplied trading name in South Africa. Confirm the registered supplier or proprietor and physical address before selling. Review POPIA special personal information requirements, the Information Officer and PAIA manual, ECTA disclosures, CPA cancellation rights and VAT with South African advisers. Verify legal entity, address, jurisdiction, taxes, age policy, lawful grounds for sensitive data, data transfers and safeguards, vendor agreements, retention windows, rights deadlines, contact for locked-out users, breach workflow and regulator details with local counsel. Check manuscript quotation permissions and provider commercial rights. The current terms are drafts. Signup acknowledgement in auth metadata is not an immutable legal record.

Keep VISIONS_OFFERS_LIVE=false through review. Until enabled, pricing leads to account requests only. Use distinct HTTPS URLs for VISIONS_CODEX_CHECKOUT_URL, VISIONS_ASCENSION_APPLICATION_URL and VISIONS_ILLUMINATION_APPLICATION_URL. Ascension covers nine calls, three per month over three months. Confirm scope, notice periods, missed calls, refunds, withdrawal and renewal rules first. The two service links are applications, not subscription processing.

The existing signed upgrade endpoint accepts trusted annual grants. Do not point an arbitrary provider webhook directly at it. Verify provider signatures, successful settlement, actual USD amount, product ID, buyer, replay handling and expiry on the trusted payment side. Test cancellation, revocation, failed renewal, double delivery and refund reconciliation in provider sandbox before enabling links. No new charges, refunds or account deletions are issued by the OS release.

Open docs/roi.html locally to change the illustrative unit-cost model. Include support, acquisition, taxes, overhead and content production expenses in the decision to launch.

## Checkout design for VISIONS in South Africa

- Leave Try for free outside billing. Offer one hosted payment of US$333 for 12 months of Codex access. Use manual renewal at first and show the expiry before purchase.
- Qualify Ascension applicants before payment. Agree to three calls per month, nine total, the session length and rescheduling rules. Collect three US$777 instalments, US$2,331 total. Use an automatically ending schedule or three individual invoices. Test that there is no fourth debit.
- Scope Illumination in writing before starting a US$999 monthly retainer. Specify outputs, hours, revisions, response times, cancellation date and the separate cost of ads or production. At the sample costs, cap work around seven hours monthly for a 30% contribution margin. Revisit the price after measuring the first month.
- Compare hosted providers on South African merchant eligibility, permitted services, USD payment and ZAR settlement, FX spread, fees on international cards, refunds, dispute costs and recurring billing. If charging ZAR, show the exact rand amount and tax treatment before confirmation. Record the agreed currency and price for each payment.
- Send only billing information and an opaque account reference to checkout. Keep reflection answers, goals and journal content out of checkout metadata. A browser success redirect is never proof of settlement.

## Nexus model connections

Chat needs the existing Supabase server configuration and APP_ENCRYPTION_KEY. Use a verified test account. Open Knowledge Base → AI Database to check personal model access. The server checks each provider's models endpoint before setting a 24-hour encrypted HTTP-only cookie scoped to the user and provider. Disconnect and sign-out expire it. Managed chat also requires GEMINI_API_KEY and a supported GEMINI_ANNUAL_TEXT_MODEL with an available coach allowance. Use provider-issued test keys to verify generation and billing before a production rollout. A model list cannot establish remaining personal credit.

For context tests use synthetic notes and two distinct accounts. Confirm the context switch starts off, that enabled requests use the signed-in owner's eligible answers and bounded note excerpts, and that journal, archived and other owners' records never appear. Earlier turns persist until a new conversation starts.
