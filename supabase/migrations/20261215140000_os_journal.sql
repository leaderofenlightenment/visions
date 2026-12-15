-- Private drafts and daily action records. No changes to existing answers or enrollments.
create table public.os_records (
  owner_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot ~ '^(day-[0-9]{4}-[0-9]{2}-[0-9]{2}|draft-(write|thumbnail|music|habits|fitness|meal|roleplay|romance|reframe|newsletter|landing|thread))$'),
  payload text not null check (length(payload) between 38 and 400000),
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now(),
  primary key(owner_id,slot)
);
alter table public.os_records enable row level security;
revoke all on public.os_records from anon, authenticated;
grant select,insert,update,delete on public.os_records to authenticated;
create policy own_os on public.os_records for all to authenticated
  using (owner_id=(select auth.uid())) with check (owner_id=(select auth.uid()));

-- Requests are reviewed by the operator. Never destroy customer data on submission.
create table public.os_requests (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('access','correction','deletion','cancel','refund','codex','ascension','illumination')),
  created_at timestamptz not null default now(),
  primary key(owner_id,kind)
);
alter table public.os_requests enable row level security;
revoke all on public.os_requests from anon, authenticated;
grant select,insert on public.os_requests to authenticated;
create policy own_requests on public.os_requests for select to authenticated using (owner_id=(select auth.uid()));
create policy submit_request on public.os_requests for insert to authenticated with check (owner_id=(select auth.uid()));

-- Preserve a lapsed member's expansion answers while allowing edits to their free framework.
create function public.protect_expansion_answers() returns trigger language plpgsql security invoker set search_path='' as $$
declare previous jsonb := '{}'::jsonb;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' then previous := old.answers; end if;
  if exists (select 1 from jsonb_each(new.answers) n full join jsonb_each(previous) p using(key)
    where coalesce(n.key,p.key) like 'EX-%' and n.value is distinct from p.value)
    and not exists(select 1 from public.profiles where user_id=auth.uid() and plan_tier='annual_333' and plan_expires_at>statement_timestamp())
  then raise exception 'Expansion Codex required' using errcode='42501'; end if;
  return new;
end $$;
create trigger guard_expansions before insert or update of answers on public.visions_frameworks
  for each row execute function public.protect_expansion_answers();
