import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { PGlite } from '@electric-sql/pglite'
import { byokTransport, geminiKeyPattern } from '../lib/ai/hybrid'
import { dailyBudget, delimitedContext, modelFor, quotaPolicy } from '../lib/ai/policy'
import { appEncryptionKey, decryptPrivateRecord, encryptPrivateRecord } from '../lib/security/crypto'
import { pageSecurityPolicy } from '../lib/security/headers'
import { inspectPhoto, maxPhotoBytes, youtubeSource, validatedJson } from '../lib/security/inputs'
import { apiRatePolicy, slidingWindowLimiter, takeApiRate, trustedClientIp } from '../lib/security/rate-limit'
import { upgradeEventSchema, upgradePayloadHash, verifyUpgradeSignature } from '../lib/security/webhook'
import { z } from 'zod'

test('encrypts private data with a unique nonce and binds it to the record and verified owner', () => {
  const owner = { userId: randomUUID(), recordId: randomUUID(), table: 'user_codex' } as const
  const key = appEncryptionKey('a'.repeat(64))
  const text = 'Private reflections and wit profile'
  const encrypted = encryptPrivateRecord(text, owner, key)
  assert.notEqual(encrypted, encryptPrivateRecord(text, owner, key))
  assert.equal(decryptPrivateRecord(encrypted, owner, key), text)
  assert.throws(() => decryptPrivateRecord(encrypted, { ...owner, userId: randomUUID() }, key), /could not be opened/)
  assert.throws(() => decryptPrivateRecord(encrypted, { ...owner, recordId: randomUUID() }, key), /could not be opened/)
  assert.throws(() => decryptPrivateRecord(encrypted, { ...owner, table: 'people_vault' }, key), /could not be opened/)
  assert.throws(() => decryptPrivateRecord(encrypted + 'a', owner, key), /could not be opened/)
  assert.throws(() => appEncryptionKey('wrong-length'), /unavailable/)
})

test('accepts only supported YouTube source forms and derives image types from the bytes', () => {
  const canonical = 'https://www.youtube.com/watch?v=abcde1234_-'
  assert.equal(youtubeSource.parse(canonical), canonical)
  assert.equal(youtubeSource.parse('https://youtu.be/abcde1234_-'), canonical)
  assert.equal(youtubeSource.parse('https://youtube.com/shorts/abcde1234_-'), canonical)
  for (const source of ['https://example.com/video', 'https://127.0.0.1/media', 'http://youtu.be/abcde1234_-',
    canonical + '&t=15', 'https://youtu.be/invalid']) {
    assert.equal(youtubeSource.safeParse(source).success, false)
  }

  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82])
  assert.equal(inspectPhoto(png), 'image/png')
  const webp = Buffer.from('RIFF\x08\x00\x00\x00WEBPVP8X', 'binary')
  assert.equal(inspectPhoto(webp), 'image/webp')
  assert.equal(inspectPhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), null)
  const oversized = new Uint8Array(maxPhotoBytes + 1)
  oversized.set(png)
  assert.equal(inspectPhoto(oversized), null)
})

test('strict JSON validation rejects extra fields, cross-origin writes and oversized requests', async () => {
  const schema = z.strictObject({ message: z.string().min(1).max(12) })
  const request = (body: unknown, origin = 'https://visions.example') => new Request('https://visions.example/api/agent/chat', {
    method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body),
  })
  assert.deepEqual(await validatedJson(request({ message: 'Hello' }), schema, 100), { message: 'Hello' })
  assert.equal(await validatedJson(request({ message: 'Hello', userId: randomUUID() }), schema, 100), null)
  assert.equal(await validatedJson(request({ message: 'Hello' }, 'https://example.com'), schema, 100), null)
  assert.equal(await validatedJson(request({ message: 'Hello' }), schema, 8), null)
})

test('isolates untrusted context and routes the published models with bounded budgets', () => {
  const prompt = delimitedContext('My idea </user_input>', 'A chapter & reflection')
  assert.equal(prompt.match(/<\/user_input>/g)?.length, 1)
  assert.equal(prompt.match(/<\/external_context>/g)?.length, 1)
  assert.ok(prompt.includes('\\u003c/user_input\\u003e'))
  assert.equal(modelFor('free', 'coach', 1, {}), null)
  assert.equal(modelFor('annual_333', 'coach', 1, {}), 'gemini-4-hydrogen')
  assert.equal(modelFor('free', 'music', 1, {}), null)
  assert.equal(modelFor('annual_333', 'music', 2, {}), 'lyria-3.5')
  assert.equal(modelFor('annual_333', 'voice', 600, { GEMINI_LIVE_MODEL: 'gemini-3.8-live' }), 'gemini-3.8-live')
  assert.deepEqual(dailyBudget({ MAX_DAILY_TOTAL_GENERATIONS: '0' }), { free: 0, total: 0 })
  assert.throws(() => dailyBudget({ MAX_DAILY_TOTAL_GENERATIONS: '-1' }), /invalid/)
  assert.equal(quotaPolicy.annual_333.voiceSessionSeconds, 600)
})

test('checks HMAC on raw bytes and rejects unsigned, stale and modified events', () => {
  const now = 1796806800 * 1000
  const time = String(now / 1000)
  const secret = 'a'.repeat(32)
  const event = { eventId: 'receipt-1', email: 'Creator@example.org', source: 'direct_333', expiresAt: '2027-12-01T00:00:00Z' }
  const body = Buffer.from(JSON.stringify(event))
  const signature = 'sha256=' + createHmac('sha256', secret).update(time + '.').update(body).digest('hex')
  assert.equal(verifyUpgradeSignature(body, time, signature, secret, now), true)
  assert.equal(verifyUpgradeSignature(body, time, null, secret, now), false)
  assert.equal(verifyUpgradeSignature(body, time, signature, secret, now + 301000), false)
  assert.equal(verifyUpgradeSignature(Buffer.concat([body, Buffer.from(' ')]), time, signature, secret, now), false)
  assert.equal(upgradeEventSchema.parse(event).email, 'creator@example.org')
  assert.equal(upgradeEventSchema.safeParse({ ...event, plan_tier: 'annual_333' }).success, false)
  assert.equal(upgradePayloadHash(upgradeEventSchema.parse(event)).length, 64)
})

test('applies a strict nonce CSP and scopes browser media to its Supabase origin', () => {
  const policy = pageSecurityPolicy('testNonce', { NODE_ENV: 'production', NEXT_PUBLIC_SUPABASE_URL: 'https://demo.supabase.co' })
  assert.match(policy, /script-src 'self' 'nonce-testNonce' 'strict-dynamic'/)
  assert.match(policy, /connect-src 'self' wss:\/\/generativelanguage.googleapis.com https:\/\/demo.supabase.co/)
  assert.ok(policy.includes("frame-ancestors 'none'"))
  assert.ok(!policy.includes("'unsafe-eval'"))
  assert.ok(!pageSecurityPolicy('testNonce', { NEXT_PUBLIC_SUPABASE_URL: 'http://example.com' }).includes('example.com'))
})

test('rate limits by sliding window and avoids trusting forwarded addresses by default', async () => {
  let now = 1000
  const take = slidingWindowLimiter(3, () => now)
  const limit = { count: 2, windowMs: 10000 }
  assert.equal(take('first', limit).allowed, true)
  assert.equal(take('first', limit).allowed, true)
  assert.deepEqual(take('first', limit), { allowed: false, retryAfter: 10 })
  assert.equal(take('other', limit).allowed, true)
  now = 11000
  assert.equal(take('first', limit).allowed, true)
  const forwarded = new Headers({ 'x-forwarded-for': '203.0.113.2', 'x-vercel-forwarded-for': '203.0.113.8' })
  assert.equal(trustedClientIp(forwarded, {}), 'unknown')
  assert.equal(trustedClientIp(forwarded, { VERCEL: '1' }), '203.0.113.8')
  const ipv6 = new Headers({ 'x-real-ip': '2001:0db8::1234:5678' })
  assert.equal(trustedClientIp(ipv6, { VISIONS_TRUSTED_IP_HEADER: 'x-real-ip' }), '2001:db8:0:0::/64')
  assert.ok(apiRatePolicy('/api/voice/token', 'POST').user.count < apiRatePolicy('/api/framework', 'POST').user.count)
  const result = await takeApiRate('user:private-id', 'voice-token', limit, {
    UPSTASH_REDIS_REST_URL: 'https://example.upstash.io', UPSTASH_REDIS_REST_TOKEN: 'fake-server-token',
  }, async (url, options) => {
    assert.equal(url, 'https://example.upstash.io')
    assert.ok(!String(options?.body).includes('private-id'))
    return Response.json({ result: 3 })
  })
  assert.deepEqual(result, { allowed: false, retryAfter: 3 })
  await assert.rejects(takeApiRate('id', 'voice-token', limit, { UPSTASH_REDIS_REST_TOKEN: 'incomplete' }), /unavailable/)
})

test('protects entitlements and content, reserves before use, and enforces quota and refund limits', async () => {
  const db = new PGlite()
  const alice = randomUUID()
  const bob = randomUUID()
  const cory = randomUUID()
  const purchaseHash = 'a'.repeat(64)
  const beforeSignupHash = 'b'.repeat(64)
  const migrations = await readdir('supabase/migrations')
  const migration = migrations.find(file => file.endsWith('_visions_agent_foundation.sql'))!
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
      create function auth.uid() returns uuid stable language sql as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);
      create table storage.objects(bucket_id text, name text);
      alter table storage.objects enable row level security;
      grant usage on schema auth, storage to authenticated;
      grant select, insert on storage.objects to authenticated;
      create policy prior_media_read on storage.objects for select to authenticated using (true);
    `)
    // One account predates the migration. Others register and confirm after it.
    await db.query("insert into auth.users values ($1,'alice@example.org',now())", [alice])
    await db.exec(await readFile('supabase/migrations/' + migration, 'utf8'))
    const workspaceMigration = migrations.find(file => file.endsWith('_managed_agent_workspaces.sql'))!
    await db.exec(await readFile('supabase/migrations/' + workspaceMigration, 'utf8'))
    const reservation = async (user: string, feature: string, cost: number, request = randomUUID(), maximum = 100) => {
      return (await db.query<{ value: { status: string; id?: string } }>(
        'select public.consume_user_quota($1,$2,$3,$4,$5,$5) value', [user, feature, cost, request, maximum],
      )).rows[0].value
    }
    const purchase = (event: string, hash: string, email: string) => db.query<{ result: string }>(
      "select apply_visions_upgrade($1,$2,$3,'direct_333',now() + interval '1 year') result", [event, hash, email])
    const tier = async (user: string) => (await db.query<{ plan_tier: string }>(
      'select plan_tier from profiles where user_id = $1', [user])).rows[0]?.plan_tier
    assert.equal(await tier(alice), 'free')
    await db.exec('set role service_role')
    assert.equal((await purchase('order-1', purchaseHash, ' ALICE@example.org ')).rows[0].result, 'applied')
    assert.equal((await purchase('order-1', purchaseHash, 'alice@example.org')).rows[0].result, 'duplicate')
    assert.equal((await purchase('order-1', beforeSignupHash, 'alice@example.org')).rows[0].result, 'conflict')
    assert.equal((await purchase('order-2', beforeSignupHash, 'BOb@example.org')).rows[0].result, 'applied')
    await db.exec('reset role')
    await db.query("insert into auth.users values ($1,'bob@example.org',null), ($2,'cory@example.org',now())", [bob, cory])
    assert.equal(await tier(alice), 'annual_333')
    assert.equal(await tier(bob), 'free')
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [bob])
    assert.equal(await tier(bob), 'annual_333')
    await db.query("insert into storage.objects values ('visions-private-media','secret.webp'),('existing','old.png')")
    const encrypted = encryptPrivateRecord('Solely owned', { userId: alice, recordId: alice, table: 'user_codex' }, Buffer.alloc(32))
    await db.query('insert into user_codex (user_id,ciphertext) values ($1,$2)', [alice, encrypted])
    await db.query("insert into habits(user_id,title,cue,routine,reward,friction_removal) values ($1,'Walk','Lunch','Walk','Rest','Prepare shoes')", [alice])

    await db.exec('set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [bob])
    assert.deepEqual((await db.query('select user_id from profiles')).rows, [{ user_id: bob }])
    assert.equal((await db.query('select * from habits')).rows.length, 0)
    assert.deepEqual((await db.query('select name from storage.objects')).rows, [{ name: 'old.png' }])
    await assert.rejects(db.query('select ciphertext from user_codex'), /permission denied/)
    await assert.rejects(db.query('select email from approved_emails'), /permission denied/)
    await assert.rejects(db.query("update profiles set plan_tier='annual_333'"), /permission denied/)
    await assert.rejects(reservation(bob, 'coach', 1), /permission denied/)

    await db.exec('set role service_role')
    const brand = (owner: string) => {
      const id = randomUUID()
      return db.query("insert into saved_assets(id,user_id,kind,title,object_path,mime_type,size_bytes) values ($1,$2,'brand_reference','Sample',$3,'image/png',500)",
        [id, owner, owner + '/' + id + '/asset.png'])
    }
    await assert.rejects(brand(cory), /annual plan/)
    for (let index = 0; index < 5; index++) await brand(alice)
    await assert.rejects(brand(alice), /reference limit/)
    const ownHabit = (await db.query<{ id: string }>('select id from habits where user_id=$1', [alice])).rows[0].id
    await assert.rejects(db.query("insert into visions_habit_days values ($1,$2,current_date,false)", [bob, ownHabit]), /foreign key/)
    await db.query("insert into visions_habit_days values ($1,$2,current_date,false)", [alice, ownHabit])
    assert.equal((await reservation(cory, 'music', 1)).status, 'locked')
    assert.equal((await reservation(cory, 'coach', 1, randomUUID(), 0)).status, 'global_limit')
    const voice = await reservation(cory, 'voice', 180)
    assert.equal(voice.status, 'reserved')
    assert.equal((await reservation(cory, 'voice', 1)).status, 'exhausted')
    assert.equal((await reservation(alice, 'voice', 601)).status, 'invalid')
    const key = randomUUID()
    const picture = await reservation(cory, 'thumbnail', 1, key, 3)
    assert.equal(picture.status, 'reserved')
    assert.equal((await reservation(cory, 'thumbnail', 1, key, 3)).status, 'duplicate')
    assert.equal((await reservation(cory, 'thumbnail', 1, randomUUID(), 3)).status, 'exhausted')
    const refund = (user: string) => db.query<{ ok: boolean }>(
      "select settle_user_quota($1,$2,'refunded') ok", [user, picture.id])
    assert.equal((await refund(bob)).rows[0].ok, false)
    assert.equal((await refund(cory)).rows[0].ok, true)
    assert.equal((await refund(cory)).rows[0].ok, false)
    assert.equal((await reservation(cory, 'thumbnail', 1, randomUUID(), 3)).status, 'reserved')
    assert.equal((await reservation(alice, 'coach', 1, randomUUID(), 3)).status, 'global_limit')
    const burst = await Promise.all(Array.from({ length: 25 }, () => reservation(cory, 'coach', 1)))
    assert.equal(burst.filter(row => row.status === 'reserved').length, 15)
    assert.equal(burst.filter(row => row.status === 'exhausted').length, 10)
    const counts = (await db.query('select total_requests,free_requests from visions_daily_budget')).rows
    assert.deepEqual(counts, [{ total_requests: 18, free_requests: 18 }])
    await db.exec('reset role')
    for (const suffix of ['_course_library.sql', '_course_small_attachments.sql', '_guided_course_workbook.sql', '_course_systems_visibility.sql', '_visions_hybrid_entitlements.sql']) {
      await db.exec(await readFile('supabase/migrations/' + migrations.find(file => file.endsWith(suffix)), 'utf8'))
    }
    const newUser = randomUUID()
    const unconfirmed = randomUUID()
    await db.query("insert into auth.users values ($1, 'welcome@example.org', now()), ($2, 'pending@example.org', null)", [newUser, unconfirmed])
    const courseLesson = '189776d8f627818aa5a5e8fcc038dc16'
    const internalLesson = '12345678123412341234123456789001'
    await db.query("insert into course_documents (id,markdown,system_context_only) values ($1,'Course lesson',false),($2,'Private internal corpus',true)",
      [courseLesson, internalLesson])
    await db.query('insert into course_enrollments (user_id) values ($1)', [cory])
    await db.exec('set role service_role')
    assert.equal((await reservation(unconfirmed, 'coach', 1)).status, 'locked')
    for (const feature of ['voice','thumbnail','music','content']) {
      assert.equal((await reservation(newUser, feature, 1)).status, 'locked')
    }
    const welcome = await Promise.all(Array.from({ length: 22 }, () => reservation(newUser, 'coach', 1)))
    assert.equal(welcome.filter(row => row.status === 'reserved').length, 10)
    assert.equal(welcome.filter(row => row.status === 'exhausted').length, 12)
    await db.query("update usage_logs set created_at=now()-interval '1 year' where user_id=$1", [newUser])
    assert.equal((await reservation(newUser, 'coach', 1)).status, 'exhausted')
    const remaining = (user: string) => db.query<{ remaining: number | null }>('select visions_welcome_remaining($1) remaining', [user])
    assert.equal((await remaining(newUser)).rows[0].remaining, 0)
    assert.equal((await remaining(unconfirmed)).rows[0].remaining, null)
    const first = welcome.find(row => row.status === 'reserved')
    await db.query("select settle_user_quota($1,$2,'refunded')", [newUser, first?.id])
    assert.equal((await remaining(newUser)).rows[0].remaining, 1)
    assert.equal((await reservation(newUser, 'coach', 1)).status, 'reserved')
    assert.equal((await reservation(alice, 'voice', 600)).status, 'reserved')

    await db.exec('set role authenticated')
    for (const [user, hasAccess] of [[newUser, false], [alice, true], [cory, true]] as const) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user])
      const lessons = await db.query('select id from course_documents')
      assert.deepEqual(lessons.rows, hasAccess ? [{ id: courseLesson }] : [])
    }
    await assert.rejects(remaining(newUser), /permission denied/)

    await db.exec('reset role')
    await db.exec(await readFile('supabase/migrations/' + migrations.find(file => file.endsWith('_visions_tester_access.sql')), 'utf8'))
    const otherTester = randomUUID()
    await db.query("insert into auth.users values ($1, 'other-tester@example.org', now())", [otherTester])
    const redeem = async (user: string) => (await db.query<{ status: string }>(
      'select public.redeem_visions_tester_access($1, 1) status', [user])).rows[0].status
    await db.exec('set role authenticated')
    await assert.rejects(redeem(newUser), /permission denied/)
    await db.exec('set role service_role')
    assert.equal(await redeem(unconfirmed), 'unverified')
    assert.equal(await redeem(alice), 'active')
    assert.equal(await redeem(newUser), 'granted')
    assert.equal(await redeem(newUser), 'active')
    assert.equal(await redeem(otherTester), 'full')
    await db.exec('set role authenticated')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [newUser])
    assert.deepEqual((await db.query('select id from course_documents')).rows, [{ id: courseLesson }])

  } finally { await db.close() }
})

test('checks managed request contracts for reflection, media controls and five-turn practice', async () => {
  const { extractInput, musicInput, thumbnailInput, writeInput } = await import('../lib/ai/skills')
  const { turnInput, fitness, person } = await import('../lib/ai/pillar-contracts')
  const request = { consent: true as const, includeCodex: false, requestId: randomUUID() }
  const video = 'https://youtu.be/abcde1234_-'
  assert.equal(extractInput.parse({ ...request, url: video }).url, 'https://www.youtube.com/watch?v=abcde1234_-')
  assert.equal(extractInput.safeParse({ ...request, url: video, userId: randomUUID() }).success, false)
  assert.equal(writeInput.safeParse({ ...request, source: 'A source', reflection: ' ' }).success, false)
  assert.equal(writeInput.safeParse({ ...request, source: 'A source', reflection: 'This reminds me of a recurring problem in my work.' }).success, true)
  assert.equal(thumbnailInput.safeParse({ ...request, direction: 'Art', style: 'editorial', ratio: '1:1', references: [] }).success, false)
  assert.equal(musicInput.safeParse({ ...request, direction: 'Audio', genre: 'Ambient', mood: 'Quiet', vocals: false, length: 'full' }).success, true)
  assert.equal(turnInput.safeParse({ ...request, scenario: 'Practise a polite refusal.', debrief: true, mode: 'banter',
    turns: Array.from({ length: 6 }, () => ({ user: 'I decline.', partner: 'Understood.' })),
  }).success, false)
  assert.equal(fitness.safeParse({ title: 'Incomplete', weeks: [] }).success, false)
  assert.equal(person.safeParse({ name: 'Test', context: 'At a workshop', interests: [], openLoops: [],
    promises: [], history: [], followUp: 'unknown' }).success, false)
})

test('the voice worklet resamples mono frames to signed 16-bit PCM at 16 kHz', async () => {
  let make: (() => { process(inputs: Float32Array[][]): boolean }) | undefined
  const outputs: ArrayBuffer[] = []
  const worklet = await readFile('public/visions-pcm.js', 'utf8')
  runInNewContext(worklet, {
    AudioWorkletProcessor: class { port = { postMessage: (buffer: ArrayBuffer) => outputs.push(buffer) } },
    registerProcessor(name: string, Processor: new () => { process(inputs: Float32Array[][]): boolean }) {
      assert.equal(name, 'visions-pcm')
      make = () => new Processor()
    },
    sampleRate: 48000,
  })
  const pcm = make!()
  const input = new Float32Array(960).fill(.5)
  assert.equal(pcm.process([[input.slice(0, 128)]]), true)
  assert.equal(outputs.length, 0)
  assert.equal(pcm.process([[input.slice(128)]]), true)
  assert.equal(outputs.length, 1)
  assert.equal(new Int16Array(outputs[0]).length, 320)
  assert.equal(new Int16Array(outputs[0])[0], 16384)
})

test('BYOK key validation rejects other providers and non-loopback cleartext delivery', () => {
  const fixture = 'AIza' + 'A'.repeat(35)
  assert.ok(geminiKeyPattern.test(fixture))
  assert.equal(geminiKeyPattern.test('sk-example'), false)
  assert.equal(geminiKeyPattern.test(fixture + ' '), false)
  assert.equal(byokTransport('https://visions.example/api/agent/chat', false), true)
  assert.equal(byokTransport('http://visions.example/api/agent/chat', true), false)
  assert.equal(byokTransport('http://localhost:3000/api/agent/chat', true), true)
  assert.equal(byokTransport('http://localhost:3000/api/agent/chat', false), false)
})

test('personal chat catalog excludes media and unrecognized models and requires generation support',async()=>{
  const {chatModels}=await import('../lib/ai/models')
  const data=['gpt-5-mini','gpt-5-mini','gpt-image-1','gpt-4o-realtime-preview','claude-sonnet-4-5','../gpt-5'].map(id=>({id}))
  assert.deepEqual(chatModels('openai',{data}),['gpt-5-mini'])
  assert.deepEqual(chatModels('anthropic',{data}),['claude-sonnet-4-5'])
  assert.deepEqual(chatModels('google',{models:[
    {name:'models/gemini-flash',supportedGenerationMethods:['generateContent']},
    {name:'models/gemini-test',supportedGenerationMethods:['embedContent']},
  ]}),['gemini-flash'])
  const scope={userId:'user-a',recordId:'google',table:'nexus_keys' as const}
  const key=appEncryptionKey('a'.repeat(64))
  const encrypted=encryptPrivateRecord('private',scope,key)
  assert.throws(()=>decryptPrivateRecord(encrypted,{...scope,userId:'user-b'},key))
  assert.throws(()=>decryptPrivateRecord(encrypted,{...scope,recordId:'openai'},key))
})
