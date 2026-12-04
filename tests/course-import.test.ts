import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { courseReading, extractWorksheet } from '../lib/course-worksheet.ts'
import { courseMaterials, learnerCourseMaterials } from '../lib/course'
import { normalizeCourse, templateMarkdown } from '../scripts/course-format.ts'

const lessonId = '189776d8f6278108ac1cfffcbc4605e8'

test('converts Notion content to native titles, lesson links, and hosted media', () => {
  const filename = 'a'.repeat(64) + '.pdf'
  const input = [
    '<h1 color="blue">Heading</h1>',
    '<callout><b>Exercise</b></callout>',
    '<page url="https://app.notion.com/p/' + lessonId + '">Read</page>',
    '<file source="notion-file-block://asset" />',
    '<embed source="" />',
  ].join('\n')
  const result = normalizeCourse(input, { 'notion-file-block://asset': filename })
  assert.match(result.markdown, /# Heading/)
  assert.match(result.markdown, /\*\*Exercise\*\*/)
  assert.ok(result.markdown.includes('#course-material=' + lessonId))
  assert.ok(result.markdown.includes('/api/course/media/' + filename))
  assert.ok(!result.markdown.includes('notion.com'))
  assert.deepEqual(result.missing, ['(empty media source)'])
  assert.match(templateMarkdown('Habits', [{ name: 'Practice', type: 'rich_text' }]), /\| Practice \| rich text \|/)
})

test('renders real worksheet blanks as stable answer slots, leaving fenced code untouched', () => {
  const source = '# Review\n\nWhat changed?\n\n- ____________\n\n```md\n- ____________\n```\n\nWhat next?\n\n______'
  const parts = extractWorksheet(source)
  assert.equal(parts.length, 2)
  assert.equal(parts[1].prompt?.number, 2)
  assert.match(parts[1].markdown, /```md/)
  assert.notEqual(parts[0].prompt?.id, parts[1].prompt?.id)
  assert.equal(extractWorksheet(source + '\n\nEnd.')[0].prompt?.id, parts[0].prompt?.id)
})

test('retires obsolete course instructions without changing saved worksheet prompt IDs', () => {
  const old = 'Use this template to start your own record. Choose **Apply in VISIONS** to connect it to your framework.\n\n______'
  const original = extractWorksheet(old)
  const current = courseReading(old)
  assert.deepEqual(current[0].prompt, original[0].prompt)
  assert.equal(current[0].markdown, 'Use the field definitions as a reference for your own record.')
})

test('course documents and assets require enrollment and learners cannot grant access', async () => {
  const db = new PGlite()
  const learner = '12345678-1234-1234-1234-123456789001'
  const visible = learnerCourseMaterials[0].id
  const internal = courseMaterials.find(item => item.group === 'Systems')!.id
  const lessonAsset = 'a'.repeat(64) + '.pdf'
  const systemAsset = 'b'.repeat(64) + '.pdf'
  const stranger = '12345678-1234-1234-1234-123456789002'
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid stable language sql as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth, storage to authenticated;
      grant select on storage.objects to authenticated;
      insert into auth.users values ('${learner}'), ('${stranger}');
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/202611260004_framework.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/202611260005_course_library.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/202611260006_course_small_attachments.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261127152503_guided_course_workbook.sql', import.meta.url), 'utf8'))
    await db.exec(await readFile(new URL('../supabase/migrations/20261202133229_unified_examination.sql', import.meta.url), 'utf8'))
    await db.exec(`
      insert into course_enrollments(user_id) values ('${learner}');
      insert into course_documents (id, markdown) values ('${visible}', 'Example lesson /api/course/media/${lessonAsset}'),
        ('${internal}', 'Internal method /api/course/media/${systemAsset}');
      insert into storage.objects values ('course-materials', '${lessonAsset}'), ('course-materials', '${systemAsset}');
      insert into course_small_attachments values ('${lessonAsset}', 'a'), ('${systemAsset}', 'b');
    `)
    const migration = (await readdir('supabase/migrations')).find(file => file.endsWith('_course_systems_visibility.sql'))!
    await db.exec(await readFile('supabase/migrations/' + migration, 'utf8'))
    await db.exec(`
      set role authenticated;
      set request.jwt.claim.sub = '${stranger}';
    `)
    assert.equal((await db.query('select id from course_documents')).rows.length, 0)
    assert.equal((await db.query('select name from storage.objects')).rows.length, 0)
    await assert.rejects(db.query('insert into course_enrollments(user_id) values ($1)', [stranger]), /permission denied/i)
    await db.exec(`set request.jwt.claim.sub = '${learner}';`)
    assert.deepEqual((await db.query('select id from course_documents')).rows, [{ id: visible }])
    assert.deepEqual((await db.query('select name from course_small_attachments')).rows, [{ name: lessonAsset }])
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [{ name: lessonAsset }])
    await assert.rejects(db.exec('update course_documents set markdown = \'changed\''), /permission denied/i)
    assert.equal((await db.query<{ tier: string }>('select tier from course_enrollments')).rows[0].tier, 'course')
    await assert.rejects(db.exec("update course_enrollments set tier = 'ai'"), /permission denied/i)
    await db.query('insert into course_responses(owner_id,material_id,prompt_id,answer) values ($1,$2,$3,$4)',
      [learner, visible, '1'.repeat(24), 'An answer'])
    await db.exec(`reset role; insert into course_enrollments(user_id) values ('${stranger}'); set role authenticated; set request.jwt.claim.sub = '${stranger}';`)
    assert.equal((await db.query('select answer from course_responses')).rows.length, 0)
    await assert.rejects(db.query('insert into course_responses(owner_id,material_id,prompt_id,answer) values ($1,$2,$3,$4)',
      [learner, visible, '2'.repeat(24), 'Cross-account write']), /row-level security/i)
    await db.exec('reset role; set role service_role')
    assert.deepEqual((await db.query('select id from course_documents where system_context_only')).rows, [{ id: internal }])
    await db.exec('reset role; set role anon')
    await assert.rejects(db.exec('select id from course_documents'), /permission denied/i)
  } finally {
    await db.close()
  }
})
