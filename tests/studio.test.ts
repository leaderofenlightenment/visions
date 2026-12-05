import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { buildIntelligenceGraph } from '../components/intelligence-graph'
import { decryptProviderKey, encryptProviderKey } from '../lib/studio/credentials'
import { runStudioProvider, testStudioProvider } from '../lib/studio/providers'
import { makePreview, type StudioAccess } from '../lib/studio/server'
import type { Artifact } from '../lib/studio/types'

test('Studio encrypts keys per owner, workspace and provider and rejects tampered values', () => {
  const master = Buffer.alloc(32, 99)
  const context = { owner: randomUUID(), workspace: randomUUID(), provider: 'eden' } as const
  const key = 'example-api-key-1'
  const sealed = encryptProviderKey(key, context, master)
  assert.notEqual(sealed, encryptProviderKey(key, context, master))
  assert.ok(!sealed.includes(key))
  assert.equal(decryptProviderKey(sealed, context, master), key)
  assert.equal(decryptProviderKey(sealed, { ...context, owner: randomUUID() }, master), null)
  assert.equal(decryptProviderKey(sealed, { ...context, workspace: randomUUID() }, master), null)
  assert.equal(decryptProviderKey(sealed, { ...context, provider: 'openai' }, master), null)
  assert.equal(decryptProviderKey(sealed.slice(0, 14) + 'AQ' + sealed.slice(16), context, master), null)
})

test('Studio tests the Eden key and saves only the approved text to its Library', async () => {
  const signal = new AbortController().signal
  const key = 'eden-key-for-tests'
  const allowed: typeof fetch = async (url, options) => {
    assert.equal(url, 'https://api.eden.so/v1/tools')
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer ' + key)
    assert.equal(options?.method, undefined)
    return Response.json({ ok: true, tools: [{ name: 'eden_create_note' }] })
  }
  await testStudioProvider('eden', key, signal, allowed)
  await assert.rejects(testStudioProvider('eden', key, signal, async () => Response.json({ tools: ['eden_read_note'] })), /Edit access/)
  const save: typeof fetch = async (url, options) => {
    assert.equal(url, 'https://mcp.eden.so/v1/tools/eden_create_note')
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer ' + key)
    assert.equal(options?.redirect, 'error')
    assert.deepEqual(JSON.parse(String(options?.body)), {
      title: 'Field notes', content: '# Approved idea', destination: { kind: 'library' }, presentation: 'document',
    })
    return Response.json({ ok: true })
  }
  assert.deepEqual(await runStudioProvider('eden', key, '# Approved idea', 'Field notes', signal, save), { kind: 'eden' })
  await assert.rejects(runStudioProvider('eden', key, 'Idea', 'Field notes', signal, async () => Response.json({ ok: false })), /did not confirm/)
})

test('providers return distinct, validated writing, image and audio outputs', async () => {
  const signal = new AbortController().signal
  const writing = { summary: 'A slow practice', idea: '# Idea', art_brief: 'Turquoise light', music_brief: 'Slow strings' }
  const idea = await runStudioProvider('writing', 'test-key', 'source excerpt', 'Title', signal, async (_url, options) => {
    assert.equal(JSON.parse(String(options?.body)).messages[0].content, 'source excerpt')
    assert.equal(new Headers(options?.headers).get('x-api-key'), 'test-key')
    return Response.json({ content: [{ type: 'text', text: JSON.stringify(writing) }] })
  })
  assert.deepEqual(idea, { kind: 'writing', data: writing })
  const webp = Buffer.from('RIFF0000WEBP000000000000')
  const image = await runStudioProvider('art', 'image-key', 'thumbnail brief', 'Title', signal, async (_url, options) => {
    assert.equal(JSON.parse(String(options?.body)).prompt, 'thumbnail brief')
    return Response.json({ data: [{ b64_json: webp.toString('base64') }] })
  })
  assert.equal(image.kind === 'media' && image.mime, 'image/webp')
  const mp3 = new Uint8Array(130)
  mp3.set([73, 68, 51])
  const audio = await runStudioProvider('music', 'music-key', 'ambient brief', 'Title', signal, async (url, options) => {
    assert.match(String(url), /\/music\?output_format=mp3/)
    assert.equal(JSON.parse(String(options?.body)).force_instrumental, true)
    return new Response(mp3)
  })
  assert.equal(audio.kind === 'media' && audio.mime, 'audio/mpeg')
  await assert.rejects(runStudioProvider('art', 'image-key', 'thumbnail brief', 'Title', signal,
    async () => Response.json({ data: [{ url: 'https://untrusted.example/payload.webp' }] })), /supported image/)
})

test('preview consent fingerprints change with idea revision and Eden receives just the edited idea', async () => {
  const access = { owner: randomUUID() } as StudioAccess
  const artifact = { id: randomUUID(), title: 'Thought', idea: 'Reviewed draft', direction: 'Private artistic direction',
    music_brief: 'Ambient mood', revision: 2, status: 'committed' } as Artifact
  const eden = await makePreview(access, artifact, 'eden')
  assert.equal(eden.text, artifact.idea)
  const changed = await makePreview(access, { ...artifact, revision: 3 }, 'eden')
  assert.notEqual(eden.fingerprint, changed.fingerprint)
  const music = await makePreview(access, artifact, 'music')
  assert.ok(music.text.includes('Ambient mood'))
  assert.ok(!music.text.includes('Private artistic direction'))
  await assert.rejects(makePreview(access, { ...artifact, status: 'draft' }, 'eden'), /Commit/)
})

test('the same Intelligence Network projects committed artifacts and saved inspiration links', () => {
  const date = '2026-12-05T00:00:00Z'
  const item = { id: randomUUID(), title: 'Stillness', kind: 'note', state: 'active', tags: [], domain: 'Philosophy',
    folder_id: null, pinned: false, updated_at: date } as const
  const artifact = { id: randomUUID(), title: 'The still point', summary: 'A study of focus', status: 'committed', updated_at: date } as const
  const draft = { ...artifact, id: randomUUID(), status: 'draft' } as const
  const graph = buildIntelligenceGraph({
    nodes: [{ ...item, tags: [] }], edges: [], artifacts: [artifact, draft],
    lineage: [{ artifact_id: artifact.id, node_key: 'capture:' + item.id },
      { artifact_id: artifact.id, node_key: 'catalog:philosophy' },
      { artifact_id: artifact.id, node_key: 'capture:' + randomUUID() }],
  }, {}, false)
  assert.equal(graph.nodes.filter(node => node.kind === 'agent').length, 1)
  assert.equal(graph.nodes.filter(node => node.kind === 'skill').length, 3)
  assert.equal(graph.nodes.filter(node => node.kind === 'artifact').length, 1)
  assert.deepEqual(graph.edges.filter(edge => edge.kind === 'lineage').map(edge => edge.from),
    ['artifact-agent', 'capture:' + item.id, 'catalog:philosophy'])
  assert.ok(graph.edges.every(edge => graph.nodes.some(node => node.id === edge.to)))
})

test('Studio migration isolates workspaces and enforces atomic run, revision, commit and discard transitions', async () => {
  const db = new PGlite()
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
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth,storage to authenticated;
      grant select,insert,delete on storage.objects to authenticated;
    `)
    const paths = await readdir('supabase/migrations')
    for (const migration of ['_cognitive_workspace.sql', '_artifact_studio.sql']) {
      await db.exec(await readFile('supabase/migrations/' + paths.find(name => name.endsWith(migration)), 'utf8'))
    }
    const owner = randomUUID()
    const other = randomUUID()
    const workspace = randomUUID()
    const otherWorkspace = randomUUID()
    const id = randomUUID()
    const capture = randomUUID()
    const otherCapture = randomUUID()
    await db.query('insert into auth.users values ($1),($2)', [owner, other])
    await db.query('insert into cognitive_workspaces(id,owner_id) values ($1,$2),($3,$4)', [workspace, owner, otherWorkspace, other])
    await db.query('insert into cognitive_items(id,workspace_id,owner_id,title) values ($1,$2,$3,$4),($5,$6,$7,$8)',
      [capture, workspace, owner, 'Source', otherCapture, otherWorkspace, other, 'Private source'])
    const draft = (artifactId: string, noteId: string) => db.query<{ result: string }>('select studio_create($1,$2,$3,$4,$5,$6) as result',
      [owner, workspace, artifactId, 'Draft', 'Creative direction', JSON.stringify([{ node_key: 'capture:' + noteId, title: 'Source', capture_id: noteId, capture_revision: 1 }])])
    const change = async (action: string, rev: number, data = {}, artifactId = id) => (await db.query<{ result: string }>(
      'select studio_change($1,$2,$3,$4,$5,$6) as result', [owner, workspace, artifactId, rev, action, JSON.stringify(data)])).rows[0].result
    await db.exec('set role service_role')
    assert.equal((await draft(id, capture)).rows[0].result, 'ok')
    assert.equal((await draft(id, capture)).rows[0].result, 'ok')
    await assert.rejects(draft(randomUUID(), otherCapture), /foreign key/)
    await db.query('insert into cognitive_provider_keys(owner_id,workspace_id,provider,ciphertext) values ($1,$2,$3,$4)', [owner, workspace, 'eden', 'test-ciphertext'])
    assert.equal(await change('commit', 1), 'incomplete')
    const writing = randomUUID()
    assert.equal(await change('claim', 1, { runId: writing, skill: 'writing', model: 'Claude' }), 'ok')
    assert.equal(await change('claim', 1, { runId: writing, skill: 'writing', model: 'Claude' }), 'duplicate')
    assert.equal(await change('edit', 1), 'busy')
    assert.equal(await change('finish', 1, { runId: writing, status: 'succeeded', summary: 'Summary', idea: 'Idea', art_brief: 'Art', music_brief: 'Music' }), 'ok')
    const art = randomUUID()
    const music = randomUUID()
    assert.equal(await change('claim', 1, { runId: art, skill: 'art', model: 'Image' }), 'stale')
    assert.equal(await change('claim', 2, { runId: art, skill: 'art', model: 'Image' }), 'ok')
    assert.equal(await change('claim', 2, { runId: music, skill: 'music', model: 'Audio' }), 'ok')
    assert.equal(await change('discard', 2), 'busy')
    assert.equal(await change('finish', 2, { runId: art, status: 'succeeded', path: 'art.webp' }), 'ok')
    assert.equal(await change('finish', 2, { runId: music, status: 'succeeded', path: 'music.mp3' }), 'ok')
    assert.equal(await change('commit', 2), 'ok')
    const eden = randomUUID()
    assert.equal(await change('claim', 3, { runId: eden, skill: 'eden', model: 'eden_create_note' }), 'ok')
    assert.equal(await change('finish', 3, { runId: eden, status: 'succeeded' }), 'ok')
    assert.equal(await change('claim', 3, { runId: randomUUID(), skill: 'eden', model: 'eden_create_note' }), 'duplicate')
    const discarded = randomUUID()
    assert.equal((await draft(discarded, capture)).rows[0].result, 'ok')
    assert.equal(await change('discard', 1, {}, discarded), 'ok')
    assert.equal(await change('claim', 1, { runId: randomUUID(), skill: 'writing', model: 'Claude' }, discarded), 'stale')

    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [other])
    assert.equal((await db.query('select * from cognitive_artifacts')).rows.length, 0)
    assert.equal((await db.query('select * from cognitive_artifact_sources')).rows.length, 0)
    assert.equal((await db.query('select * from cognitive_artifact_runs')).rows.length, 0)
    await assert.rejects(db.query('select * from cognitive_provider_keys'), /permission denied/)
    await assert.rejects(change('discard', 3), /permission denied/)
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner])
    assert.deepEqual((await db.query('select status from cognitive_artifacts order by status')).rows, [{ status: 'committed' }, { status: 'discarding' }])
    await db.query('delete from cognitive_items where id=$1', [capture])
    assert.equal((await db.query<{ capture_id: string }>('select capture_id from cognitive_artifact_sources limit 1')).rows[0].capture_id, null)
    await assert.rejects(db.query('select * from cognitive_provider_keys'), /permission denied/)
    await assert.rejects(db.query("insert into storage.objects values ('cognitive-artifacts','owner/image.webp')"), /row-level security/)
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query('select * from cognitive_artifacts'), /permission denied/)
  } finally { await db.close() }
})
