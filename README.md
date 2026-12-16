# VISIONS Reality Codex

Start with **Try for free**. Save three answers to open a daily roadmap and use the nine skill desks. See [OS rollout](docs/os-launch.md) for required setup. VISIONS is a free workbook with seven movements across Mind, Body, and Soul. **Core (21)** is the short path. **Full (63)** in Expansion Codex reveals the remaining questions and the six separate outcome markers. Both views save to one record.

The three domain pages show your own answers. The Divinity ebook opens after all 21 core questions are saved. Paid expansions reuse existing answers and save any additional detail to that same record.

## Run locally

Use Node.js 22.18 or newer and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 for the Nexus or http://localhost:3000/start for the public landing page. Without Supabase configuration, the framework saves to this browser for development. When Supabase is configured, sign in under **Account and settings** to save to your account.

```sh
npm run verify
```

This runs lint, TypeScript checks, automated tests, and a production build.

## Configure Supabase

Apply the [migrations](supabase/migrations) in filename order. For an existing Supabase project, apply the new `unified_examination` migration before deploying this app version. It initializes a blank answers document for each account while retaining the existing graph for private export. It does not carry old answers into new questions. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`. See the [deployment and data cutover guide](docs/deployment.md).

## Paid course

**The Master Creator** is paid. Enrolled learners open **Course**, read the existing hosted lessons, and save worksheets privately. The same enrollment and worksheet records support that access. See the [course publishing and enrollment guide](docs/course-import.md), [course assistant setup](docs/course-import.md#learner-edition-and-assistant), and [Eden offer status](docs/eden.md).
**Artifact Studio** combines writing, art and music in the Intelligence Network and can save approved writing to Eden. See the [Studio setup guide](docs/artifact-studio.md).

- [Project requirements](AGENTS.md)
- [Architecture](docs/architecture.md)
- [Design system](docs/design.md)
- [Database and security model](docs/data-model.md)
- [Development roadmap](docs/roadmap.md)
- [Rebuild acceptance results](docs/rebuild-verification.md)


## Second Brain

Open **Notes** in the dashboard, sign in, and create your private workspace. Create a note, journal entry, or document, or use **Capture** to save to Inbox. **Knowledge Domains** browses saved captures by domain or tag. The VISIONS Intelligence Network updates as you organize and link your captures. Markdown import and JSON export are in **Account and settings**. [Workspace guide](docs/second-brain.md)

### Managed VISIONS workspaces

For local Terminal commands, Supabase setup, Gemini configuration and the signed purchase webhook, see the [managed workspace guide](docs/managed-agent-setup.md).
