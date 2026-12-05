import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { captureFacets, emptyNote, folderPath, markdownImport, parseNote, wikiTitle } from '../lib/cognitive.ts'
import { knowledgeDomainTag, knowledgeDomains, parseKnowledgeDomainIds } from '../lib/knowledge-domains.ts'

test('validates freeform Markdown metadata and normalizes folder paths and wiki labels', () => {
  const markdown = '# A title\n\n- [ ] Action\n\n[[Another note#Evidence|Source]]'
  assert.equal(parseNote(emptyNote(' Example ', markdown))?.body, markdown)
  assert.equal(parseNote(emptyNote(' Example ', markdown))?.title, 'Example')
  assert.equal(parseNote(emptyNote('Invalid # Heading')), null)
  assert.equal(parseNote({ ...emptyNote('Example'), folder_id: '../elsewhere' }), null)
  assert.equal(parseNote({ ...emptyNote('Example'), tags: ['reading', 'reading'] })?.tags.length, 1)
  assert.equal(folderPath('Research / Reading / Books'), 'Research/Reading/Books')
  assert.equal(folderPath('Research/../Private'), null)
  assert.equal(wikiTitle(' Another note#Evidence|Source'), 'another note')
  assert.equal(markdownImport('example.md', markdown).body, markdown)
})

test('maps explicit domain tags and legacy domains without counting the same capture twice', () => {
  const facets = captureFacets([
    { domain: 'Sublime & Theology', tags: [knowledgeDomainTag('sublime'), 'theology', 'research'] },
    { domain: 'Values', tags: [knowledgeDomainTag('anthropology'), 'research'] },
  ])
  const catalog = facets.filter(facet => facet.type === 'catalog')
  assert.equal(catalog.length, 13)
  assert.deepEqual(catalog.map(facet => facet.value), knowledgeDomains.map(domain => domain.id))
  assert.equal(catalog.find(facet => facet.value === 'sublime')?.count, 1)
  assert.equal(catalog.find(facet => facet.value === 'theology-spirituality')?.count, 1)
  assert.equal(catalog.find(facet => facet.value === 'lifestyle-values')?.count, 1)
  assert.equal(catalog.find(facet => facet.value === 'creativity-art')?.count, 0)
  assert.equal(facets.find(facet => facet.type === 'tag' && facet.value === 'research')?.count, 2)
  assert.deepEqual(parseKnowledgeDomainIds(['sublime', 'sublime', 'anthropology']), ['sublime', 'anthropology'])
  assert.equal(parseKnowledgeDomainIds(['unknown']), null)
})

test('derives owner-private backlinks and search from real notes through rename, archive, restore and deletion', async () => {
  const db = new PGlite()
  const first = '23456789-1234-1234-1234-123456789001'
  const second = '23456789-1234-1234-1234-123456789002'
  async function user(id: string) {
    await db.exec('reset role; set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id])
  }
  async function add(workspace: string, title: string, body = '') {
    return (await db.query<{ id: string }>(
      'insert into cognitive_items(workspace_id,title,body) values ($1,$2,$3) returning id', [workspace,title,body],
    )).rows[0].id
  }
  async function edges() {
    return (await db.query('select source_id,target_id,relation from cognitive_edges order by source_id,target_id,relation')).rows
  }
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid stable language sql as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);
      create table storage.objects(bucket_id text,name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth,storage to authenticated;
      grant select,insert,delete on storage.objects to authenticated;
    `)
    const migration = (await readdir('supabase/migrations')).find(name => name.endsWith('_cognitive_workspace.sql'))!
    await db.exec(await readFile('supabase/migrations/' + migration, 'utf8'))
    await db.query('insert into auth.users values ($1),($2)', [first,second])
    await user(first)
    const workspace = (await db.query<{ id: string }>('insert into cognitive_workspaces default values returning id')).rows[0].id
    const source = await add(workspace, 'Reading plan', 'Pending [[Evidence#Credits|Reference]].\n`[[Ignored]]`\n```md\n[[Ignored]]\n```')
    assert.deepEqual(await edges(), [])
    const evidence = await add(workspace, 'Evidence', 'Prior research about human agency')
    await add(workspace, 'Ignored')
    assert.deepEqual(await edges(), [{ source_id: source, target_id: evidence, relation: 'LINKS_TO' }])
    assert.deepEqual((await db.query("select id from cognitive_items where search_vector @@ websearch_to_tsquery('simple', 'human agency')")).rows, [{ id: evidence }])
    await db.query("update cognitive_items set title='Published evidence', revision=2 where id=$1 and revision=1", [evidence])
    assert.deepEqual(await edges(), [{ source_id: source, target_id: evidence, relation: 'LINKS_TO' }])
    await assert.rejects(add(workspace, 'Evidence'), /already assigned/)
    assert.equal((await db.query('select revision from cognitive_versions where item_id=$1 order by revision', [evidence])).rows.length, 2)
    assert.equal((await db.query("update cognitive_items set body='Old edit', revision=2 where id=$1 and revision=1 returning id", [evidence])).rows.length, 0)
    await assert.rejects(db.query("update cognitive_items set body='Invalid revision' where id=$1",[evidence]), /new item revision/)
    await assert.rejects(db.query("update cognitive_versions set snapshot='{}' where item_id=$1",[evidence]), /permission denied/)
    await db.query("update cognitive_items set state='archived', revision=3 where id=$1", [evidence])
    assert.deepEqual(await edges(), [])
    await db.query("update cognitive_items set state='active', revision=4 where id=$1", [evidence])
    const ownFile = first + '/' + evidence + '/' + first
    await db.query("insert into storage.objects values ('cognitive-files',$1)", [ownFile])
    await db.query("insert into cognitive_files(id,workspace_id,item_id,filename,mime_type,bytes) values ($1,$2,$3,'sample.pdf','application/pdf',18)", [first,workspace,evidence])
    assert.equal((await db.query('select name from storage.objects')).rows.length, 1)
    await assert.rejects(db.query('delete from cognitive_items where id=$1',[evidence]), /foreign key/)

    await user(second)
    const other = (await db.query<{ id: string }>('insert into cognitive_workspaces default values returning id')).rows[0].id
    const otherEvidence = await add(other, 'Evidence')
    assert.deepEqual((await db.query('select id from cognitive_items')).rows, [{ id: otherEvidence }])
    assert.deepEqual(await edges(), [])
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [])
    await assert.rejects(add(workspace, 'Injected item'), /foreign key/)
    await assert.rejects(db.query("insert into cognitive_connections(workspace_id,source_id,target_id,relation) values ($1,$2,$3,'SUPPORTS')",
      [other,otherEvidence,evidence]), /foreign key/)
    await assert.rejects(db.query("insert into storage.objects values ('cognitive-files',$1)", [ownFile]), /row-level security/)

    await user(first)
    await db.query('delete from cognitive_files where id=$1', [first])
    await db.query('delete from storage.objects where name=$1', [ownFile])
    await db.query('delete from cognitive_items where id=$1', [evidence])
    assert.deepEqual(await edges(), [])
    assert.deepEqual((await db.query('select item_id from cognitive_versions where item_id=$1',[evidence])).rows, [])
    await db.exec('reset role; set role anon')
    await assert.rejects(db.query('select title from cognitive_items'), /permission denied/)
    await assert.rejects(db.query('select source_id from cognitive_edges'), /permission denied/)
  } finally { await db.close() }
})
