create table public.cognitive_artifacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  workspace_id uuid not null,
  status text not null default 'draft' check (status in ('draft', 'committed', 'discarding')),
  title text not null check (char_length(title) between 1 and 120),
  direction text not null check (char_length(direction) between 1 and 3000),
  summary text not null default '' check (char_length(summary) <= 600),
  idea text not null default '' check (char_length(idea) <= 12000),
  art_brief text not null default '' check (char_length(art_brief) <= 800),
  music_brief text not null default '' check (char_length(music_brief) <= 800),
  image_path text,
  audio_path text,
  image_revision integer,
  audio_revision integer,
  creative_revision integer not null default 1 check (creative_revision > 0),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (workspace_id, owner_id, id),
  foreign key (workspace_id, owner_id) references public.cognitive_workspaces(id, owner_id) on delete cascade
);

create table public.cognitive_artifact_sources (
  owner_id uuid not null,
  workspace_id uuid not null,
  artifact_id uuid not null,
  node_key text not null check (char_length(node_key) <= 100),
  title text not null check (char_length(title) between 1 and 150),
  capture_id uuid,
  capture_revision integer,
  foreign key (workspace_id, owner_id, artifact_id) references public.cognitive_artifacts(workspace_id, owner_id, id) on delete cascade,
  foreign key (workspace_id, owner_id, capture_id) references public.cognitive_items(workspace_id, owner_id, id) on delete set null (capture_id),
  primary key (artifact_id, node_key)
);

create table public.cognitive_artifact_runs (
  id uuid primary key,
  owner_id uuid not null,
  workspace_id uuid not null,
  artifact_id uuid,
  skill text not null check (skill in ('writing', 'art', 'music', 'eden')),
  revision integer not null,
  model text not null,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  message text,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, owner_id, artifact_id) references public.cognitive_artifacts(workspace_id, owner_id, id) on delete set null (artifact_id),
  foreign key (workspace_id, owner_id) references public.cognitive_workspaces(id, owner_id) on delete cascade
);

create table public.cognitive_provider_keys (
  owner_id uuid not null,
  workspace_id uuid not null,
  provider text not null check (provider in ('anthropic', 'openai', 'elevenlabs', 'eden')),
  ciphertext text not null,
  updated_at timestamptz not null default now(),
  primary key (workspace_id, provider),
  foreign key (workspace_id, owner_id) references public.cognitive_workspaces(id, owner_id) on delete cascade
);

create index cognitive_artifacts_recent on public.cognitive_artifacts (owner_id, workspace_id, status, updated_at desc);
create index cognitive_artifact_sources_capture on public.cognitive_artifact_sources (workspace_id, owner_id, capture_id);
create index cognitive_artifact_runs_recent on public.cognitive_artifact_runs (workspace_id, owner_id, created_at desc);
create index cognitive_artifact_runs_per_artifact on public.cognitive_artifact_runs (artifact_id, created_at desc);

do $$
declare
  dataset text;
begin
  foreach dataset in array array['cognitive_artifacts', 'cognitive_artifact_sources', 'cognitive_artifact_runs', 'cognitive_provider_keys']
  loop
    execute format('alter table public.%I enable row level security', dataset);
    execute format('revoke all on public.%I from public, anon, authenticated', dataset);
    execute format('grant select, insert, update, delete on public.%I to service_role', dataset);
    if dataset <> 'cognitive_provider_keys' then
      execute format('grant select on public.%I to authenticated', dataset);
      execute format('create policy studio_owner_read on public.%I for select to authenticated using ((select auth.uid()) = owner_id)', dataset);
    end if;
  end loop;
end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cognitive-artifacts', 'cognitive-artifacts', false, 5242880, array['image/webp', 'audio/mpeg']);

-- The server signs a specific path after checking the artifact belongs to the verified user.
-- There are no user grants or policies on this bucket. Provider credentials and generation
-- state transitions likewise use the service role after the server checks account ownership.
create function public.studio_create(p_owner uuid, p_workspace uuid, p_id uuid, p_title text, p_direction text, p_sources jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.cognitive_workspaces where id = p_workspace and owner_id = p_owner for update;
  if not found then return 'missing'; end if;
  if exists (select 1 from public.cognitive_artifacts where id = p_id and workspace_id = p_workspace and owner_id = p_owner)
    then return 'ok'; end if;
  if (select count(*) from public.cognitive_artifacts where workspace_id = p_workspace) >= 100 then return 'limit'; end if;
  insert into public.cognitive_artifacts (id, workspace_id, owner_id, title, direction)
    values (p_id, p_workspace, p_owner, p_title, p_direction);
  insert into public.cognitive_artifact_sources (workspace_id, owner_id, artifact_id, node_key, title, capture_id, capture_revision)
    select p_workspace, p_owner, p_id, src.node_key, src.title, src.capture_id, src.capture_revision
    from jsonb_to_recordset(p_sources) as src(node_key text, title text, capture_id uuid, capture_revision integer);
  return 'ok';
end
$$;

create function public.studio_change(p_owner uuid, p_workspace uuid, p_id uuid, p_revision integer, p_action text, p_data jsonb)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  draft public.cognitive_artifacts%rowtype;
  run_id uuid;
  skill_name text;
begin
  -- Serialize workspace usage claims before the artifact lock.
  if p_action = 'claim' then
    perform 1 from public.cognitive_workspaces where id = p_workspace and owner_id = p_owner for update;
  end if;
  select * into draft from public.cognitive_artifacts
    where id = p_id and owner_id = p_owner and workspace_id = p_workspace for update;
  if not found then return 'missing'; end if;
  if draft.revision <> p_revision then return 'stale'; end if;

  update public.cognitive_artifact_runs set status = 'failed', message = 'The request expired. Check the provider before retrying.'
    where artifact_id = p_id and status = 'running' and created_at < now() - interval '3 minutes';

  if p_action = 'claim' then
    run_id := (p_data->>'runId')::uuid;
    skill_name := p_data->>'skill';
    if exists (select 1 from public.cognitive_artifact_runs where id = run_id) then return 'duplicate'; end if;
    if skill_name = 'eden' then
      if draft.status <> 'committed' then return 'stale'; end if;
      if exists (select 1 from public.cognitive_artifact_runs
        where artifact_id = p_id and skill = 'eden' and status = 'succeeded' and revision = p_revision) then return 'duplicate'; end if;
    elsif draft.status <> 'draft' then return 'stale';
    end if;
    if exists (select 1 from public.cognitive_artifact_runs where artifact_id = p_id and status = 'running'
      and (skill = skill_name or skill_name = 'writing' or skill = 'writing')) then return 'busy'; end if;
    if (select count(*) from public.cognitive_artifact_runs where workspace_id = p_workspace and owner_id = p_owner
      and created_at > now() - interval '1 hour') >= 18 then return 'rate'; end if;
    insert into public.cognitive_artifact_runs (id, owner_id, workspace_id, artifact_id, revision, skill, model)
      values (run_id, p_owner, p_workspace, p_id, p_revision, skill_name, p_data->>'model');
  elsif p_action = 'finish' then
    run_id := (p_data->>'runId')::uuid;
    select skill into skill_name from public.cognitive_artifact_runs where id = run_id and artifact_id = p_id
      and revision = p_revision and status = 'running';
    if not found then return 'stale'; end if;
    update public.cognitive_artifact_runs set status = p_data->>'status', message = p_data->>'message' where id = run_id;
    if p_data->>'status' = 'succeeded' then
      if skill_name = 'writing' then
        update public.cognitive_artifacts set summary = p_data->>'summary', idea = p_data->>'idea',
          art_brief = p_data->>'art_brief', music_brief = p_data->>'music_brief', creative_revision = creative_revision + 1, revision = revision + 1, updated_at = now() where id = p_id;
      elsif skill_name = 'art' then
        update public.cognitive_artifacts set image_path = p_data->>'path', image_revision = creative_revision, updated_at = now() where id = p_id;
      elsif skill_name = 'music' then
        update public.cognitive_artifacts set audio_path = p_data->>'path', audio_revision = creative_revision, updated_at = now() where id = p_id;
      end if;
    end if;
  else
    if exists (select 1 from public.cognitive_artifact_runs where artifact_id = p_id and status = 'running') then return 'busy'; end if;
    if p_action = 'discard' and draft.status = 'discarding' then return 'ok'; end if;
    if draft.status <> 'draft' then return 'stale'; end if;
    if p_action = 'edit' then
      update public.cognitive_artifacts set title = p_data->>'title', idea = p_data->>'idea',
        summary = p_data->>'summary',
        creative_revision = creative_revision + case when idea <> p_data->>'idea' then 1 else 0 end,
        revision = revision + 1, updated_at = now()
        where id = p_id;
    elsif p_action = 'commit' then
      if draft.image_path is null or draft.audio_path is null or btrim(draft.idea) = ''
        or draft.image_revision is distinct from draft.creative_revision
        or draft.audio_revision is distinct from draft.creative_revision then return 'incomplete'; end if;
      update public.cognitive_artifacts set status = 'committed', revision = revision + 1, updated_at = now() where id = p_id;
    elsif p_action = 'discard' then
      update public.cognitive_artifacts set status = 'discarding', updated_at = now() where id = p_id;
    else return 'invalid';
    end if;
  end if;
  return 'ok';
end
$$;

revoke execute on function public.studio_create(uuid, uuid, uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.studio_change(uuid, uuid, uuid, integer, text, jsonb) from public, anon, authenticated;
grant execute on function public.studio_create(uuid, uuid, uuid, text, text, jsonb) to service_role;
grant execute on function public.studio_change(uuid, uuid, uuid, integer, text, jsonb) to service_role;
-- Required for the workspace row locks and private source checks on projects with explicit grants.
grant select, update on public.cognitive_workspaces to service_role;
grant select on public.cognitive_items to service_role;
