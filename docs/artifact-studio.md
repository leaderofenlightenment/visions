# Artifact Studio

Studio opens beside the Intelligence Network. It uses the private Second Brain workspace. A draft has a title, creative direction and up to six saved inspiration nodes. Choose catalog domains or captures in the graph or the Studio picker. A domain contributes its label. A capture contributes its title and up to 1,200 characters of its current saved revision after approval. Selecting a domain does not send its member notes.

Generate or write the Markdown idea, then preview the art and music requests. Generate each separately or request the two together. Both use the saved idea and direction from the shared brief. Each call requires approval of its displayed payload. Claude receives the selected excerpts. OpenAI and ElevenLabs receive their relevant brief and limited writing excerpts. Review the actual thumbnail and soundtrack, edit the Markdown or regenerate a result. An idea edit requires art and music from the current creative revision before committing.

**Commit to Network** adds the artifact and links to the Artifact Agent and available inspiration nodes. The graph bounds how many captures and artifacts it shows. Studio retains the full saved inspiration list. Drafts stay in Studio until committed. **Discard draft** deletes a draft and its private media. Committed writing is downloadable as Markdown. Use each media preview to open or download the original. The knowledge JSON export includes artifact text and provenance.

## Server setup

1. Apply the `artifact_studio` migration after the `cognitive_workspace` migration in a local Supabase instance or a preview project. Use a PostgreSQL 15 or later Supabase project. This adds four tables, a private Storage bucket and two server-only data functions.
2. Keep the existing public Supabase URL and publishable key. Set `VISIONS_STUDIO_SUPABASE_SECRET_KEY` or reuse `SUPABASE_SERVICE_ROLE_KEY` for that **same** project. Set `VISIONS_STUDIO_ENCRYPTION_KEY` to a unique random 32-byte value in hexadecimal. Generate it with `openssl rand -hex 32`. Add these to `.env.local` for development or private environment settings for deployment.
3. Restart Next.js. Sign in and use **Skillset Studio → Artifact Studio → Artifact library and providers**. Annual members can save and test legacy Anthropic, OpenAI, ElevenLabs and optional Eden connections. The managed Gemini creative tools live alongside the artifact library. Owners can still read their saved artifacts and remove existing connections. A connection test checks a model listing or account access. Generation permissions, available credits and licensing depend on the provider and plan.
4. The generation defaults are Claude Sonnet 5, GPT Image 2 and ElevenLabs Music v2. Override the model IDs in the server environment when changing provider availability. ElevenLabs generates a 20-second instrumental MP3. Review each provider's terms for your intended use.

The provider keys are AES-256-GCM ciphertext bound to the owner, workspace and provider. To rotate the master key, have users remove saved connections before replacing it, then re-enter their keys. API keys are excluded from exports. The app uses up to 18 generation or Eden save calls per workspace per hour. A request may last up to 115 seconds at the provider. The hosting runtime needs to support that duration. An interrupted request expires after three minutes. Check the provider before retrying an ambiguous result.

## Optional Eden handoff

Generate a key in Eden under **Settings → API** with custom **Library Edit** permission. Use the Eden connection test to confirm the key can use the note creation tool. In a committed artifact, choose **Review and save draft to Eden** and approve the saved title and writing. The result is a document in the default Eden workspace's Library. Source captures, image and audio stay in VISIONS. The Eden checkout, Course and buyer guide retain their existing connections. [Eden Workspace API](https://eden.so/developers/workspace/)

## Verification

Run `npm run verify`. The tests exercise migration permissions, owner isolation, draft state transitions, revision checks, media response validation and provider transfer contracts. Before enabling Studio in production, run a signed-in smoke test against a migrated staging project with authorized provider keys and verify media signing and the Eden Library destination. Review the workspace's storage cleanup and quota policy before offering managed accounts at scale.
