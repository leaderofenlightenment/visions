# Architecture

The Nexus uses Next.js App Router and a client-side framework workspace. The Intelligence Network projects a layered scene onto one canvas. Native controls label the Core, the three extensions, knowledge domains, and saved captures. Selecting the central Core opens the framework.

`lib/field-registry.json` defines the seven movements, three domains, framework fields, outcome markers, and expansion fields. It records each expansion's related framework fields and any read-only answer references. `lib/examination.ts` validates writes and provides the shared reading rules. The dashboard, framework, domain summaries, roadmap, and expansions use this registry and the same client state. Only the learner writes an answer. The roadmap uses the exact text the learner wrote, including the first line of each domain's outcome tasks for its next action.

Supabase Auth and Postgres provide account ownership and storage. The framework endpoint writes only registered text values and uses the expected revision to prevent stale writes. The existing owner constraint and row-level security apply to the unified record. Browser storage is a development fallback for unconfigured environments. It uses a new revision of the browser key and leaves old browser answers available for private export.

## Paid Course

The Course sidebar item is the only course entry point in the Nexus. The catalog, lesson and worksheet API, and attachment API check enrollment before returning paid material. Lesson answers remain in the paid course's existing worksheet store. They are separate from framework answers. The reader continues to resolve hosted cross-links and display authorized attachments.

The remaining Eden endpoints use their existing authorization and are independent of the new free workbook. The unified framework does not send answers to Eden or any other external provider. See [Eden fulfillment](eden.md) and [Deployment and verification](deployment.md).


## Intelligence Network and private knowledge

Notes and Knowledge Domains open in a dock beside the dashboard graph. Old `/knowledge` links lead to the Notes dock. Markdown items retain their metadata and stable IDs. A PostgreSQL trigger stores history and indexes note names and explicit references, and historical titles resolve after renames. The Intelligence Network reads a bounded set of recent captures and authorized edges. It draws containment from saved domains and tags and authored links from the edge view. Successful workspace writes refresh the graph and library. The library lists owner-scoped domain and tag counts and pages through matching captures.

Supabase Storage uses a separate private bucket and short-lived owner-checked downloads. Workspace content stays outside the course and provider integrations. [Cognitive OS plan](cognitive-os-plan.md) · [Workspace guide](second-brain.md)


## Course assistant

The assistant runs in Supabase after a verified VISIONS sign-in and enrollment check. The server chooses up to three relevant lesson excerpts and attaches the framework reference. It reads Systems material privately and derives broad guidance from its themes. The provider receives these principles and the selected lesson excerpts. The provider response links only to available lessons.

The Next.js route enforces same-origin submission and the Edge Function repeats authentication and enrollment checks. It uses the database's per-account request claim to limit usage. The learner chooses a provider and consents to the transfer. Provider keys and questions are held only for the request on the server.


## Managed VISIONS Agent foundation

The managed Gemini Agent has a separate server-only router and reservations ledger. The ledger verifies entitlements, authorizes quota and protects the daily budget before a provider call. The existing Artifact Studio continues to use the owner's provider keys. The managed Codex, conversation history and People Vault use owner-bound encrypted records. See [foundation audit and deployment settings](managed-agent-foundation.md).
