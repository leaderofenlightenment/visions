-- Preserve the existing function grants. Free coach allowance is lifetime,
-- derived from the same protected ledger that reserves and refunds usage.
create index visions_free_welcome_ledger on public.usage_logs (user_id)
  where feature = 'coach' and plan_tier = 'free';

create or replace function public.consume_user_quota(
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
  verified boolean;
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
    , verified_email is not null into tier, verified from public.profiles where user_id = p_user_id for update;
  if not found then return jsonb_build_object('status', 'no_profile'); end if;
  if exists (select 1 from public.usage_logs where user_id = p_user_id and request_id = p_request_id) then
    return jsonb_build_object('status', 'duplicate');
  end if;
  free_users := tier = 'free';
  if free_users and p_feature <> 'coach' then return jsonb_build_object('status', 'locked'); end if;
  if free_users and not verified then return jsonb_build_object('status', 'locked'); end if;
  quota_limit := case p_feature
    when 'coach' then case when free_users then 10 else 120 end
    when 'voice' then 3600
    when 'content' then 60
    when 'thumbnail' then 35
    when 'music' then 15
    when 'cache' then 4
  end;
  if free_users then
    select coalesce(sum(charged_units), 0) into used
      from public.usage_logs where user_id = p_user_id and feature = 'coach' and plan_tier = 'free';
  else
    period_start := case when p_feature in ('coach', 'cache') then day_start else month_start end;
    select coalesce(sum(charged_units), 0) into used from public.usage_logs
      where user_id = p_user_id and feature = p_feature and created_at >= period_start and plan_tier = 'annual_333';
  end if;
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

create function public.visions_welcome_remaining(p_user_id uuid)
returns integer language sql stable security invoker set search_path = '' as $$
  select case when exists (
    select 1 from public.profiles where user_id = p_user_id and verified_email is not null
  ) then greatest(0, 10 - coalesce((
    select sum(charged_units) from public.usage_logs
    where user_id = p_user_id and feature = 'coach' and plan_tier = 'free'
  ), 0))::integer else null end
$$;
revoke all on function public.visions_welcome_remaining(uuid) from public, anon, authenticated;
grant execute on function public.visions_welcome_remaining(uuid) to service_role;

-- Active Annual is a course entitlement. Previously purchased course seats remain valid.
create function public.visions_course_access()
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.course_enrollments where user_id = (select auth.uid())
  ) or exists (
    select 1 from public.profiles where user_id = (select auth.uid()) and plan_tier = 'annual_333'
      and plan_expires_at > statement_timestamp()
  )
$$;
revoke all on function public.visions_course_access() from public, anon;
grant execute on function public.visions_course_access() to authenticated;

create policy annual_can_read_course_documents on public.course_documents for select to authenticated
  using (not system_context_only and (select public.visions_course_access()));
create policy annual_can_read_course_attachments on public.course_small_attachments for select to authenticated
  using ((select public.visions_course_access()));
create policy annual_can_read_course_assets on storage.objects for select to authenticated
  using (bucket_id = 'course-materials' and (select public.visions_course_access()));
create policy annual_can_manage_course_answers on public.course_responses for all to authenticated
  using (owner_id = (select auth.uid()) and (select public.visions_course_access()))
  with check (owner_id = (select auth.uid()) and (select public.visions_course_access()));
