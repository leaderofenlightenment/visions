# Second Brain and Semantic Cortex

Apply the `cognitive_workspace` migration. The existing Supabase project and VISIONS sign-in are sufficient. Open **Second Brain** in the dashboard and choose **Create private workspace**. This release gives each account one personal workspace.

## Write and connect

- Create a note under Notes, Ideas, Journal or Knowledge Library. Use **Capture** or **Ctrl/Command + Shift + Enter** to send a note to Inbox from the Nexus or workspace.
- Write in Markdown and use **Preview** to check formatting, tables, checklists, code and math. The editor autosaves changes and records revisions. Select a previous version to restore it as a new revision.
- Use folder paths such as `Research/Reading`, tags, domains, aliases and custom properties to organize notes. Library resources have separate source, creator and locator fields.
- Type `[[Note Title]]` or use the note picker. Backlinks and outgoing links resolve within the current workspace. Renames reserve the prior titles for the same item and the preview displays the current title. The Markdown source keeps its original spelling for portability.
- Create a typed relationship with an optional source or context. Archive a note to hide it from the active graph. Restore it to bring back the links. Delete an archived note after removing its attachments to remove its revisions and dependent edges.
- Upload supported PDFs, images, audio or video up to 3.5 MB each. Downloads require workspace access and use short-lived Storage links.

## Explore and export

**Semantic Cortex** shows persisted items and authored relationships. Orbit the graph, pan, zoom, drag nodes, open the underlying item, or explore one to three hops from it. Use the node list for keyboard navigation and 2D view for a simpler display. The global view loads up to 100 recent nodes and 400 visible edges.

**Universal Search** matches words in note titles and contents, with tag and folder filters. **Import & Export** supports Markdown files and folder imports, including simple inline front-matter tags. Download Markdown from an individual note or export workspace JSON including metadata, revisions, aliases and graph data. Download original files from each note's attachment list.

## Boundaries of this release

The editor uses Markdown with formatting controls and preview. Full WYSIWYG editing, inline note transclusion, heading navigation, unlinked mention suggestions and bulk attachment transfer remain later work. Graph modes currently cover global, filtered domain and local views. Search uses PostgreSQL full text. Embedding search, AI-suggested connections, GraphRAG, provider consent, persistent AI memory and Process Through VISIONS are planned separately. [Implementation plan](cognitive-os-plan.md)
