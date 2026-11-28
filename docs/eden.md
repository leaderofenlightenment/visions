# Eden integration and fulfillment

## Launch funnel

Use the VISIONS `/start` page as the public link in your content and profile. Lead with the free Codex. Visitors can use the workbook in their browser, save a movement, and see their own words in the three workspace documents. The Core then offers a link to The Master Creator as the next step.

| Offer | Place in the funnel |
| --- | --- |
| Free Codex | Main action on the landing page |
| The Master Creator · $33 | First paid offer after the free experience. Eden handles checkout. |
| VISIONS AI · $333 | An upgrade for people who want ongoing help applying the framework. Eden handles checkout. |
| Work with Eric · $3,333 | Application for direct support. Review fit before taking payment. |

In each Eden product, keep Eden as the checkout provider. Under **Page → Where people land → My own page**, use your deployed HTTPS VISIONS URL. Send Master Creator visitors to `/start#offer-course` and VISIONS AI visitors to `/start#offer-ai`. Copy each product's **Checkout link**. For coaching, copy the Eden application link when your intake is open. [Use your own landing page](https://eden.so/help/store/use-your-own-landing-page/)

| Setting | Link |
| --- | --- |
| `VISIONS_EDEN_COURSE_CHECKOUT_URL` | The Master Creator checkout |
| `VISIONS_EDEN_AI_CHECKOUT_URL` | VISIONS AI checkout |
| `VISIONS_EDEN_COACHING_APPLICATION_URL` | Work with Eric application |

Set the links in `.env.local` for a local preview and in the deployment environment for production. Restart the local server or redeploy after changing them. The landing page and in-app Plans use the same links. A plan with a missing link displays its availability instead of displaying a purchase button.

Use Eden's buyer welcome or receipt follow-up to link to your deployed `/#settings` and explain which email to sign in with. For launch, confirm the Eden sale, then grant that learner the corresponding VISIONS tier. Test both the Eden checkout and the VISIONS access using a test buyer before sharing the funnel. [Buyer welcome](https://eden.so/help/store/choose-what-buyers-get/) · [Test your checkout](https://eden.so/help/store/test-your-checkout/) · [VISIONS enrollment](course-import.md#enroll-learners)

Automatic fulfillment can use Eden's signed purchase and refund events. Verify the signature, map product IDs to tiers, process each order once, and link access to a verified buyer identity. A redirect from checkout is for navigation. Access uses the confirmed sale and account enrollment. [Eden webhooks](https://eden.so/help/api/webhooks/)

## Available in VISIONS

Business links to Eden for creator education, research, and scheduling. The referral button uses Eric's URL and identifies it as an affiliate link. Paid Eden features depend on the learner's own Eden plan. [Eden referral program](https://eden.so/affiliates/) · [Eden plans](https://eden.so/help/account/plans-and-pricing/)

An enrolled VISIONS learner can send a draft to their own Eden Library.

1. In Eden, open **Settings → API** and create a personal key with Library edit access. For a limited key, leave unrelated scopes off. [Eden API key setup](https://eden.so/help/api/use-the-eden-api/)
2. In VISIONS, open **Business → Research, create, and publish → Send a business draft to Eden**. Load the Business Plan or enter a draft manually, then review the exact title and text.
3. Enter the key and confirm the transfer. VISIONS calls Eden's document creation endpoint. The request uses the learner's default Eden workspace. Scheduling and publication take place inside Eden. [Eden workspace API](https://eden.so/help/api/workspace-api/)

VISIONS requires enrollment and a same-origin request. The key is cleared from the browser form at submission and is used only for the server request to Eden. The integration does not persist it or load lifestyle answers, relationship records, course applications, or unpublished worksheet responses into the draft. If a transfer times out, check Eden before retrying.

## Include Eden with a VISIONS purchase

1. Apply for **Bundles and partner pricing** through Eden. Ask for the exact plan and term, whether the creator course is included, the cost per redeemed seat, support for existing Eden accounts, and how renewals and refunds work. Confirm which VISIONS tiers include Eden. [Eden partnerships](https://eden.so/partnerships/)
2. Ask how an eligible customer redeems access. A partner claim link or a batch of one-time codes can serve the initial launch. Send the assigned code or claim link after confirming payment. Ask Eden for an approved provisioning method if access should be granted automatically. Eden's public store API grants access to products in your Eden store. The partner agreement must establish how an Eden platform subscription is delivered. [Eden Store API](https://eden.so/developers/store-reference/)
3. When you have a checkout provider and approved fulfillment method, use a verified payment event to grant the VISIONS tier and issue the Eden entitlement once per order. Store fulfillment state and follow the agreed refund and cancellation rules. Test successful payments, duplicate notifications, existing Eden accounts, and refunds before advertising included access.

The current release routes configured offers to Eden checkout and uses owner-assigned VISIONS enrollment. Automated VISIONS enrollment and bundled Eden plan provisioning require separate fulfillment setup.
