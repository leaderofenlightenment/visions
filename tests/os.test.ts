import test from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { actions, briefs, started } from '../lib/os'
import { guides } from '../lib/writing-guides'
import { frameworkComplete } from '../lib/examination'
import { quotaPolicy } from '../lib/ai/policy'

test('three visions unlock a day but do not award the book or managed credits', () => {
  const answers = {'V-MIND-1':'Build','V-BODY-1':'Walk','V-SOUL-1':'Listen'}
  assert.equal(started(answers),true)
  assert.equal(started({...answers,'V-SOUL-1':' '}),false)
  assert.equal(frameworkComplete(answers),false)
  assert.equal(actions({...answers,'O-BODY-3':'Rest today\nWeekly walk'})[1],'Rest today')
  assert.equal(Object.keys(briefs).length,9)
  assert.deepEqual(Object.values(guides).map(x=>x.steps.length),[5,12,10])
  assert.ok(Object.values(quotaPolicy.free).every(n=>n===0))
})

test('private drafts and requests are isolated and expansion edits require live access',async()=>{
  const db=new PGlite()
  const alice='11111111-1111-1111-1111-111111111111'
  const bob='22222222-2222-2222-2222-222222222222'
  try {
    await db.exec(`
      create role authenticated; create role anon;
      create schema auth;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('${alice}'),('${bob}');
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      grant usage on schema auth to authenticated;
      create table public.profiles(user_id uuid,plan_tier text,plan_expires_at timestamptz);
      create table public.visions_frameworks(answers jsonb);
      grant select on profiles to authenticated;
      grant all on visions_frameworks to authenticated;
    `)
    await db.exec(await readFile('supabase/migrations/20261215140000_os_journal.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261215150000_framework_tiers.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261215160000_relationship_journal.sql','utf8'))
    await db.exec(await readFile('supabase/migrations/20261216110000_monthly_plans.sql','utf8'))
    await db.exec(`set role authenticated; set test.uid='${alice}';
      insert into os_records(owner_id,slot,payload) values(auth.uid(),'draft-write',repeat('a',80));
      insert into os_records(owner_id,slot,payload) values(auth.uid(),'month-2026-12',repeat('a',80));
      insert into os_records(owner_id,slot,payload) values(auth.uid(),'journal-relationships',repeat('a',80));
      insert into os_requests(owner_id,kind) values(auth.uid(),'access');
      insert into visions_frameworks values ('{"V-MIND-1":"test"}');
      set test.uid='${bob}';`)
    assert.equal((await db.query('select * from os_records')).rows.length,0)
    assert.equal((await db.query('delete from os_records returning slot')).rows.length,0)
    assert.equal((await db.query('select * from os_requests')).rows.length,0)
    await assert.rejects(db.exec(`insert into os_requests(owner_id,kind) values('${alice}','deletion')`),/row-level/)
    await assert.rejects(db.exec(`insert into visions_frameworks values ('{"V-BODY-2":"paid"}')`),/Codex required/)
    await assert.rejects(db.exec(`update visions_frameworks set answers='{"O-MIND-40":"marker"}'`),/Codex required/)
    const expand=`update visions_frameworks set answers='{"EX-MIND-1":"draft"}'`
    await assert.rejects(db.exec(expand),/Codex required/)
    await db.exec(`reset role; insert into profiles values('${bob}','annual_333',now()+interval '1 day'); set role authenticated;`)
    await db.exec(`update visions_frameworks set answers='{"V-BODY-2":"paid"}'`)
    await db.exec(expand)
    await db.exec(`reset role; update profiles set plan_expires_at=now()-interval '1 day'; set role authenticated;
      update visions_frameworks set answers=answers || '{"V-MIND-1":"new"}'::jsonb;`)
    await assert.rejects(db.exec("update visions_frameworks set answers='{}'"),/Codex required/)
  } finally { await db.close() }
})

import { monthWeeks, planForDay } from '../lib/calendar-plan'
test('weekly overrides apply within the month and inherit missing fields',()=>{
  const weeks=monthWeeks('2024-02')
  assert.deepEqual(weeks.map(w=>w.label),['1–4','5–11','12–18','19–25','26–29'])
  const plan={Mind:'Write',Body:'Walk','2024-02-05-Mind':'Edit'}
  assert.equal(planForDay('2024-02-11',plan)('Mind'),'Edit')
  assert.equal(planForDay('2024-02-05',plan)('Body'),'Walk')
  assert.equal(planForDay('2024-02-12',plan)('Mind'),'Write')
})
