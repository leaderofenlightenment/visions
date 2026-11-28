# VISIONS Reality Codex

Start in the **VISIONS Core** on the Nexus. The Codex walks through seven movements, with one prompt for Theosis, Creativity, and Psychology in each movement. Saving answers updates your Rule of Life, Business Plan, and Relationship Management document. Download the [user manual](public/visions-user-guide.pdf) from the Core.

## Run locally

Use Node.js 22.18 or newer and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 for the app or http://localhost:3000/start for the public landing page. Sign in under **Account and settings** to use your private workspace. When Supabase is unavailable, use this browser for non-sensitive entries. Browser and account storage are separate.

```sh
npm run verify
```

This runs lint, TypeScript checks, automated tests, and a production build. See the [deployment guide](docs/deployment.md) for hosted verification.

## Supabase setup

Create a Supabase project. Apply each SQL file in [supabase/migrations](supabase/migrations) in filename order. Create an email/password user under **Authentication → Users**. Copy `.env.example` to `.env.local`, then set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Sign in under **Account and settings**.

Existing Core answers and course notes use the same database and browser storage keys. Learners who used the earlier workbook can review their answers against the revised prompts. The rebuilt dashboard needs no new migration.

## The Master Creator and the three workspaces

- **Lifestyle** contains your Rule of Life, Sacramental Lifestyle Worksheet, and Modern Monastic bonus. Habits and journals sit below the course materials.
- **Business** takes you from your Business Plan and Career Creation Clarity through The Vortex Funnel, then to content research, creation, and scheduling with the Digital Marketing Toolkit and Eden.
- **Relationships** contains your Relationship Management document, Interpersonal Dynamic Articulation and its worksheets, and Threefold Partner Identification. Your private relationship records sit in the same workspace.

Each workspace contains its related lessons. Enrolled learners can read hosted materials, save answers and apply selected responses in the Core. A copy keeps its source ID. Editing a lesson response leaves any previously applied copy unchanged until the learner applies it again. See the [course publishing and enrollment guide](docs/course-import.md).

## Guided Codex with Eden

The Core provides the free workbook. For one question at a time, open **Guide me with Eden**, connect the Eden account used to buy an eligible product, and select **Start guided Codex**. Review the map before saving it to the three workspace documents.

Only the current movement and its question prompt go to Eden. Answers stay in VISIONS and replace saved entries only after the learner confirms the changes. Eden uses the buyer's AI credit balance. If guidance is unavailable, the workbook can continue with authored questions. [Configure the Eden guide](docs/eden.md#guide-me-with-eden)

## Eden

Open **Business → Research, create, and publish**. The referral link opens Eden. An enrolled learner with their own Eden API key can preview an approved business draft and send it to their Eden Library. The key is used for that request. VISIONS only sends the draft title and text the learner approves.

The landing page and in-app Plans both use the configured Eden checkout links for The Master Creator and VISIONS AI, plus an application link for Work with Eric. See [Eden checkout and fulfillment](docs/eden.md) for the launch funnel and setup. Bundling an Eden plan into a VISIONS purchase requires a partnership agreement and fulfillment method from Eden.

- [Project requirements](AGENTS.md)
- [Architecture](docs/architecture.md)
- [Design system](docs/design.md)
- [Database and security model](docs/data-model.md)
- [Development roadmap](docs/roadmap.md)
