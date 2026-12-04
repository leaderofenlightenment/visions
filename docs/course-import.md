# Course publishing and enrollment

Learners use VISIONS accounts. The course text and attachments live in a
private Supabase project. The public repository contains the reader, catalog
metadata, and import code.

## Configure Supabase once

Apply the checked-in Supabase migrations in filename order. Set the app's normal Supabase URL and publishable key. The migration
creates `course_documents`, `course_enrollments`, and the private
`course-materials` Storage bucket.

## Import the course privately

A reviewed private source snapshot can be used directly on the machine where
it was staged. From the project directory, run `npm run course:prepare` to check
catalog coverage and the checksums of referenced attachments.

To stage an independent copy, use a read-only Notion integration that can
access The Master Creator and the linked pages and databases, including
the Digital Marketing Toolkit. Store the credentials in a private
`.env.course-owner` file on the owner's machine:

```dotenv
NOTION_API_KEY=
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_COURSE_ADMIN_KEY=
```

`SUPABASE_COURSE_ADMIN_KEY` is a Supabase secret or legacy service-role key used
only by the owner import command. Keep it out of app runtime variables,
browser code, chat, and Git. If staging already exists, leave the Notion key
unset and run the publish step only.

```sh
npm run course:stage
npm run course:prepare
npm run course:publish
```

Staging calls Notion's Markdown endpoint and saves content under
`.course-private/`. Preparation translates internal course links to VISIONS,
checks attachment checksums, and reports missing sources. Publishing uploads
attachments to the private bucket, then upserts the document snapshot.
Rerun staging and publishing when a course page changes. The current catalog
determines which source documents are published.

The snapshot renders linked database resources as templates using their
field definitions. It does not import workspace rows or stored contacts.
Learners save worksheet answers in Course. The reader omits outbound
promotional links from the Digital Marketing Toolkit.

## Enroll learners

Create a user account under **Authentication → Users** and copy its UUID.
Use the Supabase SQL Editor to grant that learner access:

```sql
insert into public.course_enrollments(user_id)
values ('REPLACE-WITH-AUTH-USER-UUID')
on conflict (user_id) do nothing;
```

Give learners the app URL and their VISIONS sign-in instructions. They can find their paid materials under **Course**.
Test with two accounts. The enrolled account should open an imported lesson
and private attachment. The other should be blocked even when it knows the
lesson or attachment URL. To revoke enrollment, remove the corresponding
`course_enrollments` row. Issued asset links expire after 15 minutes.

[Notion Markdown API](https://developers.notion.com/reference/retrieve-page-markdown)

## Assign a paid tier

An enrollment defaults to `course` ($33). After arranging access with a learner,
update that learner's existing row to `ai` ($333) or `concierge` ($3,333).
Existing enrollment tiers and course answers remain available. Personal coaching and production work are arranged directly with Eric. [Eden fulfillment](eden.md)

## Learner edition and assistant

The learner catalog includes the nine published lessons. Systems documents remain available to server-side course retrieval. Row-level security blocks learner requests for those documents and files referenced exclusively by them. The importer records the same classification on later imports.

The reader applies the course's God wording after it identifies worksheet blanks against the original. This preserves saved prompt IDs and original source links. Lessons whose wording has been edited show an adaptation note.

Enrolled learners can open **Course → Course assistant** and supply an OpenAI or Anthropic API key and model ID. Each request requires consent. The provider receives the question, relevant lesson excerpts, framework descriptions, and broad application principles derived on the server. Provider calls use the learner's API account. VISIONS does not persist the supplied key or conversation. The app uses one assistant request per minute per learner.

Deploy the `course_systems_visibility` migration and the `course-assistant` Supabase Edge Function together. The function verifies the caller through Supabase Auth and confirms paid enrollment before retrieving context or calling a provider. Use the function's built-in Supabase runtime credentials. When deploying with the CLI, use `supabase functions deploy course-assistant --no-verify-jwt` from the linked project so the function can verify the current project's JWT signing keys through Auth. See [Supabase Edge Function authentication](https://supabase.com/docs/guides/functions/auth).
