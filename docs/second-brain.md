# Notes and the VISIONS Intelligence Network

Apply the `cognitive_workspace` migration if the existing Supabase project does not have it. Sign in to VISIONS, open **Notes** in the dashboard, and choose **Create private workspace** if prompted. Each account has one personal workspace.

## Write and connect

- Create a note, journal entry, document, or idea in **Notes**. Use **Capture** or **Ctrl/Command + Shift + Enter** to send a note to Inbox. Open **Filters** in Notes to view Inbox, archived notes, folders, or specific capture types.
- Open **Tag knowledge domains** in the editor, new note dialog, or Quick Capture. Select one or more domains to connect the saved capture to those nodes. Custom tags are available under note properties.
- Write in Markdown and use **Preview** to check formatting, tables, checklists, code and math. The editor autosaves changes and records revisions. Select a previous version to restore it as a new revision.
- Use folder paths such as `Research/Reading`, tags, domains, aliases and custom properties to organize notes. Library resources have separate source, creator and locator fields.
- Type `[[Note Title]]` or use the note picker. Backlinks and outgoing links resolve within the current workspace. Renames reserve the prior titles for the same item and the preview displays the current title. The Markdown source keeps its original spelling for portability.
- Create a typed relationship with an optional source or context. Archive a note to hide it from the active graph. Restore it to bring back the links. Delete an archived note after removing its attachments to remove its revisions and dependent edges.
- Upload supported PDFs, images, audio or video up to 3.5 MB each. Downloads require workspace access and use short-lived Storage links.

## Explore and export

The **VISIONS Intelligence Network** stays open beside Notes and Knowledge Domains. Select the Core to open the framework or select Mind, Body, or Soul to open its extension. The web shows all 13 knowledge domains, tagged captures, and links saved between notes. Select a domain to filter the library or a capture node to open its editor. Drag the background to rotate the graph, and use the graph controls to zoom or reset the view. The graph shows a bounded set of recent captures and the library browses the full collection. Reduced motion and lightweight rendering are available in Settings.

Search in **Notes** matches words in titles and contents. **Knowledge Domains** shows saved domains and tags with capture counts. In **Account and settings**, open **Import & export** to import Markdown files or folders, including simple inline front-matter tags, or export workspace JSON. Download an individual note as Markdown and original files from its attachment list.

## Boundaries of this release

The editor uses Markdown with formatting controls and preview. Full WYSIWYG editing, inline note transclusion, heading navigation, unlinked mention suggestions and bulk attachment transfer remain later work. Search uses PostgreSQL full text. Embedding search, AI-suggested connections, GraphRAG, provider consent, persistent AI memory and Process Through VISIONS are planned separately. [Implementation plan](cognitive-os-plan.md)
