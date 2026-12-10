# Managed VISIONS workspaces

The managed experience adds **VISIONS Coach**, **Business Studio**, **Lifestyle Lab**, **Relationships Studio**, and **Visions of Divinity** to the Nexus. The existing Mind, Body and Soul workbook, paid Course, and bring-your-own-key Artifact Studio still use their own records and integrations.

## Mac Terminal

After the branch containing the managed workspaces is pushed, stop the running server with Control-C and run:

```bash
cd ~/Downloads/visions && git pull --ff-only && npm ci
npm run dev
```

Open http://localhost:3000. To test against an approved local Supabase instance, apply the repository migrations there first. Hosted projects previously migrated through the Supabase connector may record a different timestamp for an existing migration. Inspect migration history before attempting a general hosted database push.

## Server setup

- Deploy `20261209090626_visions_agent_foundation.sql` followed by `20261210092907_managed_agent_workspaces.sql` in a staging Supabase project. Start from the existing migrated VISIONS schema.
- Keep the existing public Supabase URL and publishable key. Add `SUPABASE_SERVICE_ROLE_KEY` for that same project and `GEMINI_API_KEY` for the managed Google Developer API on the server. Generate `APP_ENCRYPTION_KEY` once with `openssl rand -hex 32` and keep an encrypted backup. Restart Next.js after editing `.env.local`.
- Set the public app site origin and `/auth/confirm` as an approved redirect in Supabase Auth for new account verification. Enable email confirmation for verified-email entitlements.
- A loopback Supabase development server can use `VISIONS_DEV_TIER=free npm run dev` or `VISIONS_DEV_TIER=annual_333 npm run dev`. Start with an isolated local database.
- Configure a separate `UPGRADE_WEBHOOK_SECRET` of at least 32 bytes to accept signed upgrade events. The purchaser or payment adapter must send `eventId`, `email`, `source` (`direct_333` or `logos_1000`), and `expiresAt` as ISO timestamp. Sign the exact request bytes with HMAC-SHA256 over `<unix timestamp>.<body>`. Send the Unix timestamp in `X-VISIONS-Timestamp` and `sha256=<hex digest>` in `X-VISIONS-Signature`. The route accepts a five-minute clock window and reconciles replays by event identity. Wire a trusted payment adapter to `/api/webhooks/upgrade` before sales use.
- Place publishable numbered chapter Markdown under `content/visions-of-divinity/`. The free reader currently shows a labelled primer. Annual text coaching can cache the static book context when there is enough manuscript text, subject to the same global provider budget.

## Release checks

Use `npm run verify`. Configure Upstash for a shared HTTP rate limit on multi-instance deployments. The database always controls the managed Gemini attempt caps. Before release, use dedicated staging provider credentials to verify token constraints, output formats, and the checkout sender.

Voice requires HTTPS or localhost and microphone permission. The browser receives a single-use token bounded by provider expiry. A framework change starts a new Voice session with its own reservation. Usage conservatively charges the full authorized time window because browser-reported duration cannot prove billable provider usage. The transcript is optional and encrypted. The default Live endpoint follows Google's current Developer API documentation.

The extractor examines the first ten minutes of canonical public YouTube videos and returns provider-generated timestamp suggestions. Brand, mood, meal and room photos stay in private Storage and require explicit consent before a model sees them. The 5 MB image limit requires hosting that accepts the JSON upload envelope of up to 7 MB. Training Handoff uses the browser print dialog, which can save a PDF.

[Security foundation](managed-agent-foundation.md) · [Gemini Live tokens](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) · [Lyria generation](https://ai.google.dev/gemini-api/docs/music-generation)
