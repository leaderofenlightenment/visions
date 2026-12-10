# Managed VISIONS Agent security foundation

## Repository audit

| Area | Existing implementation | Stage 1 change |
| --- | --- | --- |
| Authentication | The Next.js API uses Supabase Auth and verifies the user with `auth.getUser()`. | Managed Agent access verifies the session again before creating a server-only client. It reads verified email from Supabase Auth. |
| Workbook and memory | `visions_frameworks` stores the canonical Mind, Body, and Soul workbook. Cognitive tables back Notes and the Intelligence Network. | The managed Agent gets a new encrypted Codex for seven pillars, tone, and wit. Existing worksheet answers and cognitive records retain their storage and IDs. |
| Course | Course has separate enrollment, lessons, and Edge Function guidance. | The new VISIONS plan resolves from the verified email allowlist. Course enrollment continues independently. |
| Creative providers | Artifact Studio uses the user's own keys. Eden delivers approved writing. | Gemini uses a separate server key and quota ledger. Existing Artifact Studio media links now expire after 15 minutes. |
| Supabase | The connected project already has RLS for its existing app tables. | The additive migration creates 15 RLS-protected tables, the private managed-media bucket, and server-only quota and purchase functions. |
| HTTP | Legacy handlers use route-specific authorization, body limits, and validators. | Every Next.js API route passes through IP and verified-user sliding windows. New route helpers enforce strict schemas and bounded bodies. Browser pages use nonce-based script CSP and transport headers. |

The free reader and paid Course remain distinct. A future Codex editor can supply the approved personal context separately from the workbook. People Vault information stays private to its own workflows and requires an explicit disclosure decision before a provider receives it.

## Billing and entitlements

The database reserves managed quota before a request reaches Gemini. Prior free Coach credits in the ledger count toward the lifetime allowance. Users can connect their own Gemini key after that allowance ends. A profile lock serializes claims for the same account, and a UTC-day row lock serializes claims against the shared budget across accounts. A request ID can be reserved once per user. Daily and monthly periods use UTC. The ledger derives remaining user allowances from charged units. A provider error can release user credits, while the global attempt counter still counts the request. A stale or interrupted settlement leaves its reservation charged. SDK automatic retries are disabled. Each intentional retry or fallback call needs its own reservation.

| Feature | Free | Annual |
| --- | --- | --- |
| Coach | 10 lifetime welcome messages after email verification | 120 messages/day |
| Voice | Locked | 3,600 seconds/month, 600 seconds/session |
| Content | Writing with the user’s Gemini key after welcome access | 60 runs/month |
| Thumbnails | Locked | 35/month, up to 5 brand references |
| Music | Locked | 15 credits/month, clip costs 1, full track costs 2 |
| Cache creation | Locked | Up to 4 provider calls/day, also counted in the shared budget |

The shared cap defaults to 100 free attempts and 300 total attempts per day. Set `MAX_DAILY_TOTAL_GENERATIONS=0` to pause managed requests. These limits count provider operations. Set bounded input, output, and session limits for each capability before releasing it. In Google Cloud, restrict the managed API key to the Gemini API, use a dedicated project, and configure the account's supported provider-level billing controls.

Supabase verification triggers and the server's verified-user check reconcile the plan. Payment event reconciliation uses a signed, strict payload, a unique event ID, and a semantic payload digest. A concurrent signup and purchase serialize on the normalized email. The webhook route and auth integration with the purchase sender are Stage 3. Stage 1 contains the verifier and transactional audit function. Refund and revocation events need an explicit purchase contract before exposing the webhook.

## Secrets, data, and HTTP controls

- Put `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_ENCRYPTION_KEY`, `UPGRADE_WEBHOOK_SECRET`, and optional Upstash credentials in private server configuration. Keep `NEXT_PUBLIC_SUPABASE_URL` and the publishable key as the existing public settings. Use a secret for the same Supabase project. Generate a unique encryption key with `openssl rand -hex 32`.
- AES-256-GCM uses a fresh 96-bit nonce and binds each envelope to its table, owner and record. The existing workbook, Course data, and BYOK storage retain their formats. Back up the managed key before storing new records. Rotate it via a versioned re-encryption procedure before retiring the old key.
- The new media bucket is private and blocks direct client access. Its owner-scoped signing helper checks the database record and object path and grants a 15-minute URL. The upload guard checks PNG/JPEG/WebP headers and limits images to 5 MB. The YouTube validator reconstructs a fixed canonical watch URL. The future extractor passes that canonical URL to Gemini without making server requests to arbitrary URLs.
- The application hashes rate-limit identities. Configure both Upstash REST values for shared sliding windows across deployment replicas. A configured Redis failure returns a temporary error. With both values empty, the process-local limiter protects single-instance development and the database still enforces global Gemini reservations. On self-hosted production, set `VISIONS_TRUSTED_IP_HEADER` to a header your ingress overwrites at every request. Vercel uses its platform-forwarded IP. Unknown addresses share a fallback bucket.
- Next.js uses a fresh per-document nonce and dynamic HTML rendering. The policy keeps the graph and KaTeX's inline styles and scopes storage media to the configured Supabase origin. Remote provider HTTP calls stay server-side. Browser connections permit the documented Gemini Live WebSocket origin for the later voice feature.
- `npm run build` checks emitted client JS, CSS, JSON, and source maps for configured secrets or per-build test values. It also rejects public aliases of the protected environment variables.
- KaTeX and its Markdown adapters share the patched KaTeX version. The Notes preview preserves math nodes when it resolves wiki links.
- Delimited model context serializes and escapes supplied text so user data cannot create new input delimiters. Future handlers still need validated outputs, tool permission checks, and user confirmation for writes. Existing Markdown uses React-rendered content with HTML disabled.

## Stage 2 handoff

1. Integrate the Personal Codex save and read paths with owner-filtered encrypted records and revision checks. Add the reader when publishable chapter Markdown is available.
2. Add the unified coach using the shared router and prompt boundaries. Fetch private context only for the requested framework and consent scope.
3. Implement live voice with a single locked token, a 60-second start window, the requested duration limits, and server-accounted usage. Keep the full reservation until trusted accounting can establish actual seconds. The current Google token guide documents `v1beta`; the foundation uses the documented beta endpoint. Test token constraints, disabled session resumption, transcripts, and cutoff against a dedicated Gemini project before exposure.
4. Add the development-only tier control in the app with an isolated test database. Implement tier previews without granting production entitlements.

[Gemini model inventory](https://ai.google.dev/gemini-api/docs/models) · [Gemini ephemeral tokens](https://ai.google.dev/gemini-api/docs/ephemeral-tokens) · [Next.js nonce CSP](https://nextjs.org/docs/app/guides/content-security-policy)
