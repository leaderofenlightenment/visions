-- Add a private personal workspace alongside the examination and paid course.
create table public.cognitive_workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);

create table public.cognitive_folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  owner_id uuid not null default auth.uid(),
  path text not null check (char_length(path) between 1 and 250),
  path_key text generated always as (lower(path)) stored,
  foreign key (workspace_id, owner_id) references public.cognitive_workspaces(id, owner_id) on delete cascade,
  unique (workspace_id, owner_id, id),
  unique (workspace_id, path_key)
);

create table public.cognitive_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  owner_id uuid not null default auth.uid(),
  kind text not null default 'note' check (kind in ('note','idea','journal','resource')),
  state text not null default 'active' check (state in ('inbox','active','archived')),
  title text not null check (char_length(btrim(title)) between 1 and 160 and title !~ '[\[\]#|\r\n]'),
  body text not null default '' check (char_length(body) <= 100000),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 20),
  tags text[] not null default '{}' check (cardinality(tags) <= 30),
  folder_id uuid,
  domain text not null default '' check (char_length(domain) <= 80),
  pinned boolean not null default false,
  metadata jsonb not null default '{}' check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 12000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, title), 'A') ||
    setweight(to_tsvector('simple'::regconfig, body), 'B')
  ) stored,
  foreign key (workspace_id, owner_id) references public.cognitive_workspaces(id, owner_id) on delete cascade,
  foreign key (workspace_id, owner_id, folder_id) references public.cognitive_folders(workspace_id, owner_id, id)
    on delete set null (folder_id),
  unique (workspace_id, owner_id, id)
);

create table public.cognitive_versions (
  workspace_id uuid not null,
  owner_id uuid not null,
  item_id uuid not null,
  revision integer not null,
  snapshot jsonb not null,
  saved_at timestamptz not null default now(),
  foreign key (workspace_id, owner_id, item_id) references public.cognitive_items(workspace_id, owner_id, id) on delete cascade,
  primary key (item_id, revision)
);

create table public.cognitive_names (
  workspace_id uuid not null,
  owner_id uuid not null,
  item_id uuid not null,
  name_key text not null,
  historical boolean not null default false,
  foreign key (workspace_id, owner_id, item_id) references public.cognitive_items(workspace_id, owner_id, id) on delete cascade,
  primary key (workspace_id, name_key)
);

create table public.cognitive_references (
  workspace_id uuid not null,
  owner_id uuid not null,
  item_id uuid not null,
  name_key text not null,
  foreign key (workspace_id, owner_id, item_id) references public.cognitive_items(workspace_id, owner_id, id) on delete cascade,
  primary key (item_id, name_key)
);

create table public.cognitive_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  owner_id uuid not null default auth.uid(),
  source_id uuid not null,
  target_id uuid not null,
  relation text not null check (relation in (
    'RELATES_TO','LINKS_TO','SUPPORTS','CONTRADICTS','DERIVED_FROM','CITES','PART_OF','INFLUENCES','EXPLAINS',
    'APPLIED_THROUGH','ALIGNS_WITH','CONTRIBUTES_TO','ASSOCIATED_WITH','DEPENDS_ON','PRECEDES','GENERATED_BY','MENTIONS'
  )),
  source_note text not null default '' check (char_length(source_note) <= 1000),
  verification text not null default 'authored' check (verification in ('authored','verified','disputed')),
  created_at timestamptz not null default now(),
  check (source_id <> target_id),
  foreign key (workspace_id, owner_id, source_id) references public.cognitive_items(workspace_id, owner_id, id) on delete cascade,
  foreign key (workspace_id, owner_id, target_id) references public.cognitive_items(workspace_id, owner_id, id) on delete cascade,
  unique (source_id, target_id, relation)
);

create table public.cognitive_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  owner_id uuid not null default auth.uid(),
  item_id uuid not null,
  filename text not null check (char_length(filename) between 1 and 180),
  mime_type text not null,
  bytes integer not null check (bytes between 1 and 3500000),
  object_path text generated always as (owner_id::text || '/' || item_id::text || '/' || id::text) stored,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, owner_id, item_id) references public.cognitive_items(workspace_id, owner_id, id),
  unique (object_path)
);

create index cognitive_folders_by_owner on public.cognitive_folders (owner_id, workspace_id);
create index cognitive_items_recent on public.cognitive_items (owner_id, workspace_id, pinned desc, updated_at desc, id);
create index cognitive_items_folder on public.cognitive_items (owner_id, workspace_id, folder_id) where folder_id is not null;
create index cognitive_items_tags on public.cognitive_items using gin(tags);
create index cognitive_items_fts on public.cognitive_items using gin(search_vector);
create index cognitive_versions_owner on public.cognitive_versions (owner_id, item_id);
create index cognitive_names_item on public.cognitive_names (owner_id, item_id);
create index cognitive_references_target on public.cognitive_references (workspace_id, name_key);
create index cognitive_references_owner on public.cognitive_references (owner_id, item_id);
create index cognitive_connections_target on public.cognitive_connections (owner_id, target_id);
create index cognitive_files_item on public.cognitive_files (owner_id, item_id);

do $$
declare item_table text;
begin
  foreach item_table in array array[
    'cognitive_workspaces','cognitive_folders','cognitive_items','cognitive_versions',
    'cognitive_names','cognitive_references','cognitive_connections','cognitive_files'
  ] loop
    execute format('alter table public.%I enable row level security', item_table);
    execute format('revoke all on public.%I from public, anon, authenticated', item_table);
    execute format('grant select on public.%I to authenticated', item_table);
    execute format('create policy cognitive_owner on public.%I for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', item_table);
  end loop;
end $$;

grant insert on public.cognitive_workspaces, public.cognitive_folders to authenticated;
grant insert (workspace_id, kind, state, title, body, aliases, tags, folder_id, domain, pinned, metadata)
  on public.cognitive_items to authenticated;
grant update (kind, state, title, body, aliases, tags, folder_id, domain, pinned, metadata, revision)
  on public.cognitive_items to authenticated;
grant delete on public.cognitive_items to authenticated;
grant insert (workspace_id, source_id, target_id, relation, source_note, verification), delete
  on public.cognitive_connections to authenticated;
grant insert (id, workspace_id, item_id, filename, mime_type, bytes), delete
  on public.cognitive_files to authenticated;

create schema if not exists private;

create function private.cognitive_bump_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.revision <> old.revision + 1 then raise exception 'A new item revision is required'; end if;
  new.updated_at := now();
  return new;
end $$;

create trigger cognitive_bump_revision before update on public.cognitive_items
for each row execute function private.cognitive_bump_revision();

-- Trigger-derived names and versions are never writable through the Data API.
create function private.cognitive_index_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare name_value text;
begin
  if (select auth.uid()) is distinct from new.owner_id and (select auth.uid()) is not null then
    raise exception 'Workspace owner mismatch';
  end if;
  foreach name_value in array array[new.title] || new.aliases loop
    if char_length(btrim(name_value)) not between 1 and 160 or name_value ~ '[\[\]#|\r\n]' then
      raise exception 'Invalid note name or alias';
    end if;
    insert into public.cognitive_names as names(workspace_id, owner_id, item_id, name_key, historical)
      values (new.workspace_id, new.owner_id, new.id, lower(btrim(name_value)), lower(btrim(name_value)) = lower(btrim(new.title)))
    on conflict (workspace_id, name_key) do update set historical = names.historical or excluded.historical
    where names.item_id = excluded.item_id and excluded.historical and not names.historical;
    if not exists (
      select 1 from public.cognitive_names as n where n.workspace_id = new.workspace_id
        and n.name_key = lower(btrim(name_value)) and n.item_id = new.id
    ) then
      raise exception 'Name or alias is already assigned' using errcode = '23505';
    end if;
  end loop;
  delete from public.cognitive_names as n
    where n.item_id = new.id and not n.historical
      and not exists (select 1 from unnest(new.aliases) as alias(name) where lower(btrim(alias.name)) = n.name_key);

  if tg_op = 'INSERT' or new.body is distinct from old.body then
    delete from public.cognitive_references where item_id = new.id;
    insert into public.cognitive_references(workspace_id, owner_id, item_id, name_key)
    select distinct new.workspace_id, new.owner_id, new.id,
      lower(btrim(split_part(split_part(ref.match[1], '|', 1), '#', 1)))
    from (
      select line, sum((line ~ '^[[:blank:]]{0,3}(`{3,}|~{3,})')::integer)
        over (order by ordinal) as fences
      from regexp_split_to_table(new.body, E'\n') with ordinality as lines(line, ordinal)
    ) as content
    cross join lateral regexp_matches(regexp_replace(content.line, '`[^`]*`', '', 'g'), '\[\[([^\]]+)\]\]', 'g') as ref(match)
    where content.fences % 2 = 0 and content.line !~ '^[[:blank:]]{0,3}(`{3,}|~{3,})'
      and char_length(btrim(split_part(split_part(ref.match[1], '|', 1), '#', 1))) between 1 and 160;
  end if;
  insert into public.cognitive_versions(workspace_id, owner_id, item_id, revision, snapshot)
    values (new.workspace_id, new.owner_id, new.id, new.revision,
      to_jsonb(new) - array['search_vector','workspace_id','owner_id','id','created_at','updated_at','revision']);
  return new;
end $$;

revoke execute on function private.cognitive_index_item() from public, anon, authenticated;
create trigger cognitive_index_item after insert or update on public.cognitive_items
for each row execute function private.cognitive_index_item();

create view public.cognitive_edges with (security_invoker = true) as
select distinct r.owner_id, r.workspace_id, r.item_id as source_id, n.item_id as target_id,
  'LINKS_TO'::text as relation, 'wiki'::text as origin, ''::text as source_note,
  'explicit'::text as verification, source.created_at, null::uuid as id
from public.cognitive_references r
join public.cognitive_names n using (workspace_id, owner_id, name_key)
join public.cognitive_items source on source.id = r.item_id and source.state <> 'archived'
join public.cognitive_items target on target.id = n.item_id and target.state <> 'archived'
where r.item_id <> n.item_id
union all
select c.owner_id, c.workspace_id, c.source_id, c.target_id, c.relation,
  'user'::text, c.source_note, c.verification, c.created_at, c.id
from public.cognitive_connections c
join public.cognitive_items source on source.id = c.source_id and source.state <> 'archived'
join public.cognitive_items target on target.id = c.target_id and target.state <> 'archived';

revoke all on public.cognitive_edges from public, anon, authenticated;
grant select on public.cognitive_edges to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cognitive-files','cognitive-files',false,3500000,array[
  'application/pdf','image/png','image/jpeg','image/webp','image/gif','audio/mpeg','audio/wav','audio/mp4','video/mp4','video/webm'
]);

create policy cognitive_file_read on storage.objects for select to authenticated
  using (bucket_id = 'cognitive-files' and split_part(name,'/',1) = (select auth.uid())::text);
create policy cognitive_file_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'cognitive-files'
    and split_part(name,'/',1) = (select auth.uid())::text
    and split_part(name,'/',3) ~ '^[0-9a-f-]{36}$' and split_part(name,'/',4) = ''
    and exists (select 1 from public.cognitive_items n
      where n.owner_id = (select auth.uid()) and n.id::text = split_part(name,'/',2)));
create policy cognitive_file_delete on storage.objects for delete to authenticated
  using (bucket_id = 'cognitive-files' and split_part(name,'/',1) = (select auth.uid())::text);
