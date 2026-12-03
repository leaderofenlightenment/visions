# Personal Cognitive Operating System

## Phase 0 audit

The Nexus at `/` is a Next.js App Router interface. The examination registry, owner-scoped answers and roadmap already work. The Canvas hero opens that examination. It is a decorative visualization. The new graph has a separate route and uses persisted knowledge only. The paid Course has its own enrollment gate, materials, storage policy and saved responses.

The connected Supabase project has the same nine public tables as the repository migrations, with RLS enabled. Reuse the existing email and password session helper, request validation and database. The legacy personal and source endpoints already support owner-scoped records, habit completions and licensed passages. They provide a basis for later integration. They do not yet supply a knowledge ontology or shared workspace. Eden's existing adapters are scoped to a purchaser guide and explicit draft submission. They provide no shared retrieval, persistent memory, agent orchestration or embedding service.

## Boundaries

- Keep the examination API, legacy personal records, source passages, and paid Course separate from the new data plane.
- Open a private personal workspace with the existing VISIONS account. Give every item a stable ID. Notes, ideas, journal entries and library references use the same Markdown and metadata model.
- Keep item owners and workspace IDs on derived rows and cross-object foreign keys. Search and graph traversal run as the authenticated owner. Scoped writes use optimistic revisions. Index title keys, link targets, owner lookups and full-text content.
- Store wiki references and historical names separately from editable Markdown. Resolve references to the original item ID. Show the current title after rename and reserve old names for the original note. Archive suppresses a node from the active graph while preserving links for restoration.
- Store knowledge files separately from Course assets. Authorize every upload and download. Restrict types and size. Keep user text and files out of provider calls until there is an explicit consent model.

## Delivery milestones

| Phase | Increment and verification |
| --- | --- |
| 1. Second Brain | Private workspace, Markdown editing with preview, inbox, nested folder paths, tags, backlinks, revision history, portable Markdown and JSON, private resource attachments. Test creation, edits, autosave conflicts, rename and isolation. Add richer editing, vault migration and media capture as follow-up work. |
| 2. Semantic Cortex | Use workspace items as nodes, resolved wiki links and authored relationships as edges. Add interactive Three.js navigation, a 2D fallback, local and global modes, filters and bounded loading. Test that archiving, renaming and deleting items affect the graph. |
| 3. Semantic intelligence | Add a provenance-preserving ingestion queue with per-item revision idempotency. Benchmark pgvector before introducing more infrastructure. Build embeddings, entity resolution, hybrid retrieval and a review queue. Imported text is evidence, with no access to tools or policy. Verify both semantic and graph retrieval against two isolated users. |
| 4. VISIONS integration | Define explicit scopes and consent for each agent. Add editable Process Through VISIONS suggestions, source references and optional retrieved-edge highlights. Persist only approved memory. Require human acceptance before turning suggestions into objects or writing back. |
| 5. Life operating system | Integrate owned journal, goals, projects, tasks, habits, relationships and systems. Map legacy modules with reviewed adapters and keep relationship access separately scoped. Add ethical business workflows with existing provider and approval boundaries. |
| 6. Advanced intelligence | Add optional evidence-linked contradiction, serendipity, timeline, genealogy, decision and knowledge-gap tools. Evaluate unsupported claims, run costs, latency and usefulness before expansion. |

## Deployment

Start with local PostgreSQL tests and a production build. Apply the additive migration to Supabase before a hosted workspace smoke test. Exercise the same sign-in and isolation with development accounts before public rollout. Later AI phases require a configured reasoning and embedding provider plus permissions, cost controls, auditability and citation verification. A successful Second Brain build does not establish semantic or AI capabilities.
