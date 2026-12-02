import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { answerCount, answerLimit, coreFields, domains, fields, nextAction, parseAnswers } from '../lib/examination.ts'

const migration = await readFile('supabase/migrations/20261202133229_unified_examination.sql', 'utf8')

test('accepts only the registry’s writable text fields, preserving the writer’s exact words', () => {
  const writable = fields.filter(field => !field.reuse).map(field => field.id)
  const text = '  First line.\nSecond line. '
  assert.deepEqual(parseAnswers({ [coreFields[0].id]: text }), { [coreFields[0].id]: text })
  assert.deepEqual(parseAnswers({ [coreFields[0].id]: ' \t' }), {})
  assert.equal(parseAnswers({ unregistered: 'text' }), null)
  assert.equal(parseAnswers({ [coreFields[0].id]: 10 }), null)
  assert.equal(parseAnswers({ [coreFields[0].id]: 'x'.repeat(answerLimit + 1) }), null)
  for (const field of fields.filter(field => field.reuse)) {
    assert.equal(parseAnswers({ [field.id]: 'A repeated answer' }), null)
    for (const source of field.reuse!) assert.ok(writable.includes(source))
  }
  const validator = migration.split('revoke execute', 1)[0]
  assert.deepEqual([...validator.matchAll(/'((?:EX-)?[A-Z]+-(?:MIND|BODY|SOUL)-[^']+)'/g)].map(match => match[1]), writable)
})

test('uses the first physical line of the daily tasks field without making an inference', () => {
  for (const domain of domains) {
    assert.equal(nextAction({ [domain.next_action]: '  Call today.\r\nAnother task.' }, domain), '  Call today.')
    assert.equal(nextAction({ [domain.next_action]: '\nLater line.' }, domain), undefined)
    assert.equal(nextAction({}, domain), undefined)
  }
  assert.equal(answerCount({ [coreFields[0].id]: '  ' }, coreFields), 0)
})

test('preserves old graphs and paid enrollment and isolates the shared writable framework row', async () => {
  const db = new PGlite()
  const first = '12345678-1234-1234-1234-123456789001'
  const second = '12345678-1234-1234-1234-123456789002'
  const legacy = { ideas: [{ id: 'legacy', detail: 'Kept for private export' }], connections: [] }
  const retiredOnly = 'a'.repeat(64) + '.pdf'
  const shared = 'b'.repeat(64) + '.pdf'
  const retiredDocument = '3bd776d8f62780a982c7db4762dda603'
  const activeDocument = '189776d8f6278108ac1cfffcbc4605e8'
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create function auth.uid() returns uuid stable language sql as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create table auth.users(id uuid primary key);
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth, storage to authenticated;
      grant select on storage.objects to authenticated;
    `)
    await db.query('insert into auth.users values ($1), ($2)', [first, second])
    for (const file of ['202611260004_framework.sql', '202611260005_course_library.sql', '202611260006_course_small_attachments.sql', '20261127152503_guided_course_workbook.sql']) {
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'))
    }
    await db.query('insert into public.visions_frameworks (owner_id, graph) values ($1, $2)', [first, JSON.stringify(legacy)])
    await db.query('insert into public.course_enrollments (user_id,tier) values ($1,$2)', [first, 'ai'])
    await db.query('insert into public.course_documents (id,markdown) values ($1,$2),($3,$4)',
      [retiredDocument, `/api/course/media/${retiredOnly} /api/course/media/${shared}`, activeDocument, '/api/course/media/' + shared])
    await db.query("insert into storage.objects values ('course-materials',$1),('course-materials',$2)", [retiredOnly, shared])
    await db.query("insert into public.course_small_attachments values ($1,'a'),($2,'b')", [retiredOnly, shared])
    await db.exec(migration)
    assert.deepEqual((await db.query('select graph, answers from public.visions_frameworks')).rows, [{ graph: legacy, answers: {} }])
    assert.equal((await db.query('select id from public.course_documents')).rows.length, 2)
    assert.equal((await db.query('select * from storage.objects')).rows.length, 2)

    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${second}';`)
    assert.equal((await db.query('select answers from public.visions_frameworks')).rows.length, 0)
    assert.equal((await db.query('select id from public.course_documents')).rows.length, 0)
    assert.equal((await db.query('select name from public.course_small_attachments')).rows.length, 0)
    const draft = { [coreFields[0].id]: 'My answer' }
    assert.equal((await db.query('update public.visions_frameworks set answers=$1 where owner_id=$2 returning owner_id', [draft, first])).rows.length, 0)
    await db.query('insert into public.visions_frameworks (answers) values ($1)', [draft])
    await assert.rejects(db.query('insert into public.visions_frameworks (answers) values ($1)', [draft]), /duplicate key/i)

    await db.exec(`set request.jwt.claim.sub = '${first}';`)
    assert.deepEqual((await db.query('select tier from public.course_enrollments')).rows, [{ tier: 'ai' }])
    assert.deepEqual((await db.query('select id from public.course_documents')).rows, [{ id: activeDocument }])
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [{ name: shared }])
    assert.deepEqual((await db.query('select name from public.course_small_attachments')).rows, [{ name: shared }])
    await assert.rejects(db.query('update public.visions_frameworks set answers=$1', [{ invalid: 'answer' }]), /check constraint/i)
    assert.equal((await db.query('update public.visions_frameworks set answers=$1, revision=2 where revision=1 returning revision', [draft])).rows.length, 1)
    assert.equal((await db.query('update public.visions_frameworks set answers=$1, revision=2 where revision=1 returning revision', [draft])).rows.length, 0)
    assert.deepEqual((await db.query('select graph, answers from public.visions_frameworks')).rows, [{ graph: legacy, answers: draft }])
  } finally {
    await db.close()
  }
})
