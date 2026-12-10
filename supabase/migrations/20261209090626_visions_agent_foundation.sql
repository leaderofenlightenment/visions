-- Add the managed Gemini workspace beside the existing workbook, paid Course and BYOK Studio.
create schema visions_private;
revoke all on schema visions_private from public, anon, authenticated;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_email text check (verified_email = lower(btrim(verified_email))),
  plan_tier text not null default 'free' check (plan_tier in ('free', 'annual_333')),
  plan_expires_at timestamptz,
  updated_at timestamptz not null default now()
);
create index visions_profiles_by_email on public.profiles (verified_email) where verified_email is not null;

create table public.approved_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  plan_tier text not null default 'annual_333' check (plan_tier = 'annual_333'),
  source text not null check (source in ('direct_333', 'logos_1000')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table public.visions_upgrade_events (
  event_id text primary key check (char_length(event_id) between 1 and 100),
  payload_hash text not null check (payload_hash ~ '^[a-f0-9]{64}$'),
  approval_id uuid references public.approved_emails(id) on delete set null,
  received_at timestamptz not null default now()
);

create table public.user_codex (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- A single authenticated envelope for the seven pillars, tone and wit profile.
  ciphertext text not null check (char_length(ciphertext) between 41 and 150000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null,
  framework text not null check (framework in ('general', 'business', 'lifestyle', 'relationships')),
  role text not null check (role in ('user', 'assistant')),
  ciphertext text not null check (char_length(ciphertext) between 41 and 180000),
  created_at timestamptz not null default now()
);
create index visions_chat_by_conversation on public.chat_messages (user_id, conversation_id, created_at);

create table public.visions_daily_budget (
  day date primary key,
  total_requests integer not null default 0 check (total_requests >= 0),
  free_requests integer not null default 0 check (free_requests between 0 and total_requests)
);
create table public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  feature text not null check (feature in ('coach', 'voice', 'content', 'thumbnail', 'music', 'cache')),
  plan_tier text not null check (plan_tier in ('free', 'annual_333')),
  reserved_units integer not null check (reserved_units between 1 and 600),
  charged_units integer not null check (charged_units between 0 and reserved_units),
  state text not null default 'reserved' check (state in ('reserved', 'succeeded', 'refunded')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (user_id, request_id),
  unique (user_id, id)
);
create index visions_usage_by_period on public.usage_logs (user_id, feature, created_at);

create table public.voice_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reservation_id uuid not null unique,
  framework text not null check (framework in ('general', 'fitness', 'people_vault', 'roleplay')),
  model text not null check (char_length(model) between 1 and 100),
  expires_at timestamptz not null,
  ended_at timestamptz,
  transcript_ciphertext text check (char_length(transcript_ciphertext) <= 400000),
  created_at timestamptz not null default now(),
  foreign key (user_id, reservation_id) references public.usage_logs(user_id, id) on delete cascade
);

create table public.saved_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('brand_reference', 'meal_photo', 'room_photo', 'mood_photo', 'thumbnail', 'music')),
  title text not null check (char_length(title) between 1 and 160),
  object_path text not null unique check (object_path like user_id::text || '/' || id::text || '/%'),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'audio/wav')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now()
);
create index visions_assets_by_kind on public.saved_assets (user_id, kind, created_at desc);

create table public.fitness_programs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  cue text not null,
  routine text not null,
  reward text not null,
  friction_removal text not null,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
create table public.habit_audits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id uuid not null,
  notes text not null,
  created_at timestamptz not null default now(),
  foreign key (user_id, habit_id) references public.habits(user_id, id) on delete cascade
);
create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);
create table public.people_vault (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- The envelope holds both identifying details and relationship notes.
  ciphertext text not null check (char_length(ciphertext) between 41 and 180000),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.roleplay_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('boundaries', 'negotiation', 'apology', 'criticism', 'banter')),
  ciphertext text not null check (char_length(ciphertext) between 41 and 400000),
  created_at timestamptz not null default now()
);

create index visions_fitness_by_user on public.fitness_programs (user_id, created_at desc);
create index visions_habits_by_user on public.habits (user_id, created_at desc);
create index visions_habit_audits_by_habit on public.habit_audits (user_id, habit_id, created_at desc);
create index visions_decisions_by_user on public.decisions (user_id, created_at desc);
create index visions_people_by_user on public.people_vault (user_id, updated_at desc);
create index visions_roleplay_by_user on public.roleplay_sessions (user_id, created_at desc);
create index visions_voice_by_user on public.voice_sessions (user_id, created_at desc);

do $$
declare dataset text;
begin
  foreach dataset in array array[
    'profiles', 'user_codex', 'approved_emails', 'visions_upgrade_events', 'visions_daily_budget', 'usage_logs',
    'chat_messages', 'voice_sessions', 'saved_assets', 'fitness_programs', 'habits', 'habit_audits',
    'decisions', 'people_vault', 'roleplay_sessions'
  ] loop
    execute format('alter table public.%I enable row level security', dataset);
    execute format('revoke all on public.%I from public, anon, authenticated', dataset);
    execute format('grant select, insert, update, delete on public.%I to service_role', dataset);
    if dataset not in ('approved_emails', 'visions_upgrade_events', 'visions_daily_budget') then
      execute format('create policy visions_owner_read on public.%I for select to authenticated using ((select auth.uid()) = user_id)', dataset);
    end if;
  end loop;
end
$$;

grant select (user_id, plan_tier, plan_expires_at, updated_at) on public.profiles to authenticated;
grant select (user_id, feature, charged_units, state, created_at) on public.usage_logs to authenticated;
grant select (id, user_id, framework, model, expires_at, ended_at, created_at) on public.voice_sessions to authenticated;
grant select on public.saved_assets, public.fitness_programs, public.habits, public.habit_audits, public.decisions to authenticated;
-- Encrypted Codex, chat, roleplay and contact bodies are read and decrypted only by the server.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visions-private-media', 'visions-private-media', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'audio/mpeg', 'audio/wav']);

-- Shared Storage policies must never grant a browser direct access to this bucket.
create policy visions_private_media_server_only on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'visions-private-media') with check (bucket_id <> 'visions-private-media');

create function public.refresh_visions_entitlement(p_user_id uuid, p_verified_email text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  normalized text := nullif(lower(btrim(p_verified_email)), '');
  expiry timestamptz;
  tier text := 'free';
begin
  if normalized is not null then
    perform pg_advisory_xact_lock(hashtextextended('visions-entitlement:' || normalized, 0));
    select expires_at into expiry from public.approved_emails
      where email = normalized and expires_at > statement_timestamp();
    if found then tier := 'annual_333'; end if;
  end if;
  insert into public.profiles (user_id, verified_email, plan_tier, plan_expires_at)
    values (p_user_id, normalized, tier, expiry)
  on conflict (user_id) do update set verified_email = excluded.verified_email, plan_tier = excluded.plan_tier,
    plan_expires_at = excluded.plan_expires_at, updated_at = statement_timestamp()
  where (profiles.verified_email, profiles.plan_tier, profiles.plan_expires_at)
    is distinct from (excluded.verified_email, excluded.plan_tier, excluded.plan_expires_at);
  return tier;
end
$$;

create function visions_private.sync_auth_entitlement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.refresh_visions_entitlement(new.id, case when new.email_confirmed_at is not null then new.email end);
  return new;
end
$$;
revoke all on function visions_private.sync_auth_entitlement() from public, anon, authenticated;
create trigger visions_sync_auth_entitlement after insert or update of email, email_confirmed_at on auth.users
for each row execute function visions_private.sync_auth_entitlement();

insert into public.profiles (user_id, verified_email)
  select id, case when email_confirmed_at is not null then nullif(lower(btrim(email)), '') end from auth.users
  on conflict (user_id) do nothing;

-- Called by the webhook handler only after signature and payload validation.
create function public.apply_visions_upgrade(p_event_id text, p_payload_hash text, p_email text, p_source text, p_expires_at timestamptz)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  normalized text := lower(btrim(p_email));
  previous_hash text;
  approval uuid;
begin
  insert into public.visions_upgrade_events (event_id, payload_hash) values (p_event_id, p_payload_hash)
    on conflict (event_id) do nothing;
  if not found then
    select payload_hash into previous_hash from public.visions_upgrade_events where event_id = p_event_id;
    return case when previous_hash = p_payload_hash then 'duplicate' else 'conflict' end;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('visions-entitlement:' || normalized, 0));
  insert into public.approved_emails (email, source, expires_at) values (normalized, p_source, p_expires_at)
    on conflict (email) do update set
      source = case when excluded.expires_at > approved_emails.expires_at then excluded.source else approved_emails.source end,
      expires_at = greatest(approved_emails.expires_at, excluded.expires_at)
    returning id, expires_at into approval, p_expires_at;
  update public.visions_upgrade_events set approval_id = approval where event_id = p_event_id;
  if p_expires_at > statement_timestamp() then
    update public.profiles set plan_tier = 'annual_333', plan_expires_at = p_expires_at, updated_at = statement_timestamp()
      where verified_email = normalized;
  end if;
  return 'applied';
end
$$;

-- Both counters and the per-user reservation commit before the provider call.
-- Refunds release user credits. Daily global attempts always count against the cap.
create function public.consume_user_quota(
  p_user_id uuid, p_feature text, p_cost int,
  p_request_id uuid default gen_random_uuid(), p_max_free int default 100, p_max_total int default 300
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  request_time timestamptz := statement_timestamp();
  utc_day date := (request_time at time zone 'UTC')::date;
  day_start timestamptz := utc_day::timestamp at time zone 'UTC';
  month_start timestamptz := date_trunc('month', request_time at time zone 'UTC') at time zone 'UTC';
  period_start timestamptz;
  tier text;
  free_users boolean;
  daily public.visions_daily_budget%rowtype;
  quota_limit int;
  used bigint;
  reservation uuid;
begin
  if p_user_id is null or p_request_id is null or p_feature is null or p_cost is null
    or p_max_free is null or p_max_total is null or p_max_free not between 0 and 100000
    or p_max_total not between 0 and 100000 or p_max_free > p_max_total
    or (case p_feature
        when 'voice' then p_cost not between 1 and 600
        when 'music' then p_cost not in (1, 2)
        when 'coach' then p_cost <> 1
        when 'content' then p_cost <> 1
        when 'thumbnail' then p_cost <> 1
        when 'cache' then p_cost <> 1
        else true
      end) then
    return jsonb_build_object('status', 'invalid');
  end if;

  select case when plan_tier = 'annual_333' and plan_expires_at > request_time then 'annual_333' else 'free' end
    into tier from public.profiles where user_id = p_user_id for update;
  if not found then return jsonb_build_object('status', 'no_profile'); end if;
  if exists (select 1 from public.usage_logs where user_id = p_user_id and request_id = p_request_id) then
    return jsonb_build_object('status', 'duplicate');
  end if;
  free_users := tier = 'free';
  quota_limit := case p_feature
    when 'coach' then case when free_users then 15 else 120 end
    when 'voice' then case when free_users then 180 else 3600 end
    when 'content' then case when free_users then 2 else 60 end
    when 'thumbnail' then case when free_users then 1 else 35 end
    when 'music' then case when free_users then 0 else 15 end
    when 'cache' then case when free_users then 0 else 4 end
  end;
  if quota_limit = 0 then return jsonb_build_object('status', 'locked'); end if;
  if p_feature = 'voice' and free_users and (
    p_cost > 180 or exists (
      select 1 from public.usage_logs where user_id = p_user_id and feature = 'voice'
        and created_at >= day_start and state <> 'refunded'
    )
  ) then return jsonb_build_object('status', 'exhausted'); end if;

  period_start := case when p_feature in ('coach', 'cache') then day_start else month_start end;
  select coalesce(sum(charged_units), 0) into used from public.usage_logs
    where user_id = p_user_id and feature = p_feature and created_at >= period_start;
  if used + p_cost > quota_limit then return jsonb_build_object('status', 'exhausted'); end if;

  insert into public.visions_daily_budget(day) values (utc_day) on conflict do nothing;
  select * into daily from public.visions_daily_budget where day = utc_day for update;
  if daily.total_requests >= p_max_total or (free_users and daily.free_requests >= p_max_free) then
    return jsonb_build_object('status', 'global_limit');
  end if;
  update public.visions_daily_budget set total_requests = total_requests + 1,
    free_requests = free_requests + (case when free_users then 1 else 0 end) where day = utc_day;
  insert into public.usage_logs (user_id, request_id, feature, plan_tier, reserved_units, charged_units, created_at)
    values (p_user_id, p_request_id, p_feature, tier, p_cost, p_cost, request_time) returning id into reservation;
  return jsonb_build_object('status', 'reserved', 'id', reservation, 'tier', tier, 'remaining', quota_limit - used - p_cost);
end
$$;

create function public.settle_user_quota(p_user_id uuid, p_reservation_id uuid, p_outcome text, p_voice_seconds int default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_outcome is null or p_outcome not in ('succeeded', 'refunded') or coalesce(p_voice_seconds, 0) < 0 then return false; end if;
  -- Serialize settlement with quota reads. Callers may set voice seconds only from trusted server accounting.
  perform 1 from public.profiles where user_id = p_user_id for update;
  update public.usage_logs set state = p_outcome,
    charged_units = case when p_outcome = 'refunded' then 0
      when feature = 'voice' and p_voice_seconds is not null then least(p_voice_seconds, reserved_units)
      else reserved_units end,
    settled_at = statement_timestamp()
  where id = p_reservation_id and user_id = p_user_id and state = 'reserved';
  return found;
end
$$;

revoke all on function public.refresh_visions_entitlement(uuid,text),
  public.apply_visions_upgrade(text,text,text,text,timestamptz),
  public.consume_user_quota(uuid,text,int,uuid,int,int),
  public.settle_user_quota(uuid,uuid,text,int) from public, anon, authenticated;
grant execute on function public.refresh_visions_entitlement(uuid,text),
  public.apply_visions_upgrade(text,text,text,text,timestamptz),
  public.consume_user_quota(uuid,text,int,uuid,int,int),
  public.settle_user_quota(uuid,uuid,text,int) to service_role;
