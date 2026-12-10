create function visions_private.guard_brand_reference_count()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  allowed boolean;
begin
  if new.kind <> 'brand_reference' then return new; end if;
  select plan_tier = 'annual_333' and plan_expires_at > statement_timestamp()
    into allowed from public.profiles where user_id = new.user_id for update;
  if allowed is distinct from true then raise exception 'Brand references require an active annual plan' using errcode = '42501'; end if;
  if (select count(*) from public.saved_assets where user_id = new.user_id and kind = 'brand_reference') >= 5 then
    raise exception 'Brand reference limit reached' using errcode = '23514';
  end if;
  return new;
end
$$;
revoke all on function visions_private.guard_brand_reference_count() from public, anon, authenticated;
grant usage on schema visions_private to service_role;
grant execute on function visions_private.guard_brand_reference_count() to service_role;
create trigger visions_brand_reference_limit before insert on public.saved_assets
for each row execute function visions_private.guard_brand_reference_count();

create table public.visions_habit_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null,
  day date not null,
  completed boolean not null,
  primary key (user_id, habit_id, day),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);
alter table public.visions_habit_days enable row level security;
revoke all on public.visions_habit_days from public, anon, authenticated;
grant select on public.visions_habit_days to authenticated;
grant select, insert, update, delete on public.visions_habit_days to service_role;
create policy visions_habit_day_owner on public.visions_habit_days
  for select to authenticated using ((select auth.uid()) = user_id);
