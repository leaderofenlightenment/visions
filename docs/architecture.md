# Architecture

The Nexus uses Next.js App Router and a client-side framework workspace. A procedural Canvas 2D scene draws the neural network. Its centered native button opens the same framework as the examination action.

`lib/field-registry.json` defines the seven movements, three domains, framework fields, outcome markers, and expansion fields. It records each expansion's related framework fields and any read-only answer references. `lib/examination.ts` validates writes and provides the shared reading rules. The dashboard, framework, domain summaries, roadmap, and expansions use this registry and the same client state. Only the learner writes an answer. The roadmap uses the exact text the learner wrote, including the first line of each domain's outcome tasks for its next action.

Supabase Auth and Postgres provide account ownership and storage. The framework endpoint writes only registered text values and uses the expected revision to prevent stale writes. The existing owner constraint and row-level security apply to the unified record. Browser storage is a development fallback for unconfigured environments. It uses a new revision of the browser key and leaves old browser answers available for private export.

## Paid Course

The Course sidebar item is the only course entry point in the Nexus. The catalog, lesson and worksheet API, and attachment API check enrollment before returning paid material. Lesson answers remain in the paid course's existing worksheet store. They are separate from framework answers. The reader continues to resolve hosted cross-links and display authorized attachments.

The remaining Eden endpoints use their existing authorization and are independent of the new free workbook. The unified framework does not send answers to Eden or any other external provider. See [Eden fulfillment](eden.md) and [Deployment and verification](deployment.md).


## Second Brain and Semantic Cortex

The authenticated `/knowledge` workspace extends the existing app. Markdown items carry their own metadata and stable IDs. An atomic PostgreSQL trigger stores history and indexes note names and explicit references. Historical titles resolve to the same note after a rename. The same owner-filtered edge view supplies backlinks, graph traversal and the 3D scene. Browser rendering uses a bounded set of nodes and falls back to an interactive 2D view when WebGL is unavailable.

Supabase Storage uses a separate private bucket and short-lived owner-checked downloads. Workspace content stays outside the course and provider integrations. [Cognitive OS plan](cognitive-os-plan.md) · [Workspace guide](second-brain.md)
