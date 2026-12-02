-- The former graph remains untouched for owner-private export and rollback.
-- The answer allowlist is the registry's writable IDs at this migration version.
create function public.valid_visions_answers(value jsonb) returns boolean
language sql immutable strict
set search_path = ''
as $$
  select case when jsonb_typeof(value) <> 'object' then false else not exists (
    select 1 from jsonb_each(value) as answer(id, body)
    where not (id = any (array[
        'V-MIND-1', 'V-MIND-2', 'V-MIND-3', 'V-BODY-1', 'V-BODY-2', 'V-BODY-3',
        'V-SOUL-1', 'V-SOUL-2', 'V-SOUL-3', 'I-MIND-1', 'I-MIND-2', 'I-MIND-3',
        'I-BODY-1', 'I-BODY-2', 'I-BODY-3', 'I-SOUL-1', 'I-SOUL-2', 'I-SOUL-3',
        'S-MIND-1', 'S-MIND-2', 'S-MIND-3', 'S-BODY-1', 'S-BODY-2', 'S-BODY-3',
        'S-SOUL-1', 'S-SOUL-2', 'S-SOUL-3', 'INS-MIND-1', 'INS-MIND-2', 'INS-MIND-3',
        'INS-BODY-1', 'INS-BODY-2', 'INS-BODY-3', 'INS-SOUL-1', 'INS-SOUL-2', 'INS-SOUL-3',
        'O-MIND-1', 'O-MIND-2', 'O-MIND-3', 'O-BODY-1', 'O-BODY-2', 'O-BODY-3',
        'O-SOUL-1', 'O-SOUL-2', 'O-SOUL-3', 'O-MIND-40', 'O-MIND-90', 'O-BODY-40',
        'O-BODY-90', 'O-SOUL-40', 'O-SOUL-90', 'N-MIND-1', 'N-MIND-2', 'N-MIND-3',
        'N-BODY-1', 'N-BODY-2', 'N-BODY-3', 'N-SOUL-1', 'N-SOUL-2', 'N-SOUL-3',
        'SYS-MIND-1', 'SYS-MIND-2', 'SYS-MIND-3', 'SYS-BODY-1', 'SYS-BODY-2', 'SYS-BODY-3',
        'SYS-SOUL-1', 'SYS-SOUL-2', 'SYS-SOUL-3', 'EX-MIND-V-1', 'EX-MIND-V-2', 'EX-MIND-V-3',
        'EX-MIND-V-4', 'EX-MIND-V-5', 'EX-MIND-INT-1', 'EX-MIND-INT-3', 'EX-MIND-INT-4', 'EX-MIND-S-1',
        'EX-MIND-S-2', 'EX-MIND-S-3', 'EX-MIND-S-4', 'EX-MIND-S-5', 'EX-MIND-INS-1', 'EX-MIND-INS-2',
        'EX-MIND-INS-3', 'EX-MIND-O-1', 'EX-MIND-O-2', 'EX-MIND-O-3', 'EX-MIND-NEG-1', 'EX-MIND-NEG-2',
        'EX-MIND-NEG-3', 'EX-MIND-SOL-1', 'EX-MIND-SOL-2', 'EX-MIND-SOL-3', 'EX-BODY-V-5', 'EX-BODY-I-2',
        'EX-BODY-I-3', 'EX-BODY-I-6', 'EX-BODY-S-2', 'EX-BODY-S-3', 'EX-BODY-S-5', 'EX-BODY-S-7',
        'EX-BODY-INS-2', 'EX-BODY-INS-4', 'EX-BODY-O-5', 'EX-BODY-O-6', 'EX-BODY-N-A1-2', 'EX-BODY-N-A1-3',
        'EX-BODY-N-A1-4', 'EX-BODY-N-A1-5', 'EX-BODY-N-A2-1', 'EX-BODY-N-A2-2', 'EX-BODY-N-A2-3', 'EX-BODY-N-A2-4',
        'EX-BODY-N-A2-5', 'EX-BODY-N-A3-1', 'EX-BODY-N-A3-2', 'EX-BODY-N-A3-3', 'EX-BODY-N-A3-4', 'EX-BODY-N-A3-5',
        'EX-BODY-N-2', 'EX-BODY-N-3', 'EX-BODY-N-5', 'EX-BODY-SYS-5', 'EX-BODY-SYS-6', 'EX-BODY-SYS-7',
        'EX-BODY-SYS-8', 'EX-BODY-SYS-9', 'EX-BODY-SYS-10', 'EX-BODY-SYS-11', 'EX-BODY-SYS-12', 'EX-SOUL-V-3',
        'EX-SOUL-V-5', 'EX-SOUL-I-3', 'EX-SOUL-I-4', 'EX-SOUL-S-3', 'EX-SOUL-S-4', 'EX-SOUL-S-5',
        'EX-SOUL-S-6', 'EX-SOUL-S-8', 'EX-SOUL-INS-2', 'EX-SOUL-INS-4', 'EX-SOUL-O-5', 'EX-SOUL-N-2',
        'EX-SOUL-N-3', 'EX-SOUL-N-5', 'EX-SOUL-N-6', 'EX-SOUL-SYS-ACC-2', 'EX-SOUL-SYS-ACC-3', 'EX-SOUL-SYS-ACC-4',
        'EX-SOUL-SYS-ACC-5', 'EX-SOUL-SYS-ACC-7', 'EX-SOUL-SYS-ACC-8', 'EX-SOUL-SYS-BLD-1', 'EX-SOUL-SYS-BLD-2', 'EX-SOUL-SYS-BLD-3',
        'EX-SOUL-SYS-BLD-4', 'EX-SOUL-SYS-BLD-5', 'EX-SOUL-SYS-BLD-6', 'EX-SOUL-SYS-BLD-7', 'EX-SOUL-SYS-BLD-8', 'EX-SOUL-SYS-LIF-1',
        'EX-SOUL-SYS-LIF-2', 'EX-SOUL-SYS-LIF-4', 'EX-SOUL-SYS-LIF-5', 'EX-SOUL-SYS-LIF-6', 'EX-SOUL-SYS-LIF-7', 'EX-SOUL-SYS-REV-1',
        'EX-SOUL-SYS-REV-2'
    ]))
    or jsonb_typeof(body) <> 'string'
    or char_length(body #>> '{}') > 1200
  ) end;
$$;

revoke execute on function public.valid_visions_answers(jsonb) from public;
grant execute on function public.valid_visions_answers(jsonb) to authenticated;

alter table public.visions_frameworks
  alter column graph set default '{"ideas":[],"connections":[]}'::jsonb,
  add column answers jsonb not null default '{}'::jsonb
    check (public.valid_visions_answers(answers));

grant insert (answers), update (answers) on public.visions_frameworks to authenticated;

-- Retired course material stays available to an administrator for private export.
-- Authenticated learners only see active documents and their referenced assets.
create policy "Retired material is private to administrators"
  on public.course_documents as restrictive for select to authenticated
  using (id not in (
    '3bd776d8f62780a982c7db4762dda603',
    '3bd776d8f6278060ae08ee81e9984996',
    '3bd776d8f627808696f1da10ea2f0037'
  ));

create policy "Paid course assets belong to active documents"
  on storage.objects as restrictive for select to authenticated
  using (bucket_id <> 'course-materials' or exists (
    select 1 from public.course_documents d
    where strpos(d.markdown, '/api/course/media/' || objects.name) > 0
  ));

create policy "Paid course fallback files belong to active documents"
  on public.course_small_attachments as restrictive for select to authenticated
  using (exists (
    select 1 from public.course_documents d
    where strpos(d.markdown, '/api/course/media/' || course_small_attachments.name) > 0
  ));
