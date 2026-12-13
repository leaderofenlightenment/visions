# Deployment and verification

Run `npm ci` and `npm run verify` at the revision being deployed. Use the Next.js preset and the project's supported Node version. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the deployment environment. Apply the Supabase migrations in filename order. On an existing project, apply the `unified_examination` migration before publishing the new app. Rehearse against a separate project or snapshot first.

## Private legacy export and cutover

The update adds `visions_frameworks.answers` with an empty default while retaining `graph` and all old rows. The migration also restricts learner access to retired course materials while preserving the original rows for an administrator’s private export. Permanent cleanup of retired resources is a separate operation that follows export verification.

Before permanently deleting anything, export the relevant database tables privately with a database backup or encrypted logical export. Include legacy graphs, course documents, learner worksheet responses, enrollments, and attachment bytes. For any affected Storage objects, download their bytes separately. PostgreSQL backups only hold Storage metadata. Check the source and export row counts, reconcile the material and file references, and verify the file content hashes or a restore of the export. Preserve the export and its encryption key separately from the public repository and application runtime.

Browser-only graphs and drafts remain in the previous browser keys `visions.framework.v1` and `visions.nexus.v1`. Back those up on each relevant device before clearing old browser storage. Never use the export to populate the new field IDs automatically. For rollback, retain the old deployable revision and leave the old columns available.

## Hosted smoke test

1. Check desktop, mobile and keyboard access. Open the framework from the neural core and confirm focus starts at the first unanswered short-path question.
2. As a signed-in learner, save one core answer and one full-path answer. Switch lengths and reload. Change a source answer and open the matching expansion.
3. Finish the 21 core fields. Verify each roadmap quote comes from your own data, next actions use the first physical line of the daily tasks field, and empty answers show gaps.
4. In a separate browser profile, verify that a second account cannot read or change the first learner's answers.
5. Open Course as an enrolled learner, open a lesson and save a worksheet answer. Sign out, then try the lesson and attachment URLs as a guest and an unenrolled account. Verify that a retired material link cannot open.
6. Open `/start` to check the offer availability and follow the old Lifestyle, Business, and Relationships links to their new domains.

## Account emails

In Supabase Authentication → URL Configuration set Site URL to the production origin
(`https://visions-blush.vercel.app` for this deployment). Allow both exact redirect URLs:

- `https://visions-blush.vercel.app/auth/confirm`
- `https://visions-blush.vercel.app/auth/recover`

Add equivalent URLs for each trusted development origin. Enable Confirm email for verified
signups. Default Supabase templates using `{{ .ConfirmationURL }}` use PKCE. Open the
latest link in the browser that requested it. For cross-browser use, the Confirm signup
and Reset password templates can instead link to
`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}` and
`{{ .SiteURL }}/auth/recover?token_hash={{ .TokenHash }}` respectively.
These templates always return to Site URL. Avoid email link tracking or prefetching
that consumes one-time links. Configure production SMTP for delivery to external testers.

With a test account, verify signup, resend, and recovery from Account. Check expired
links show a retry path, the new password works after logout, and the previous one fails.
