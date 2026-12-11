alter table public.approved_emails drop constraint approved_emails_source_check;
alter table public.approved_emails add constraint approved_emails_source_check
  check (source in ('direct_333', 'logos_1000', 'tester_code'));

create table visions_private.tester_redemptions (
  email text primary key,
  redeemed_at timestamptz not null default statement_timestamp()
);
alter table visions_private.tester_redemptions enable row level security;
revoke all on visions_private.tester_redemptions from public, anon, authenticated;

-- Only the trusted server can call this after validating the code.
create function public.redeem_visions_tester_access(p_user_id uuid, p_seat_limit integer)
returns text language plpgsql security definer set search_path = '' as $$
declare
  verified_email text;
  expiry timestamptz := statement_timestamp() + interval '1 year';
begin
  if p_seat_limit is null or p_seat_limit not between 1 and 1000 then
    return 'unavailable';
  end if;
  select lower(btrim(email)) into verified_email from auth.users
    where id = p_user_id and email_confirmed_at is not null and email is not null;
  if not found then return 'unverified'; end if;

  perform pg_advisory_xact_lock(hashtextextended('visions-tester-campaign', 0));
  perform pg_advisory_xact_lock(hashtextextended('visions-entitlement:' || verified_email, 0));
  if exists (select 1 from public.approved_emails where email = verified_email
      and expires_at > statement_timestamp()) then return 'active'; end if;
  if exists (select 1 from visions_private.tester_redemptions where email = verified_email)
    then return 'redeemed'; end if;
  if (select count(*) from visions_private.tester_redemptions) >= p_seat_limit then return 'full'; end if;

  insert into visions_private.tester_redemptions (email) values (verified_email);
  insert into public.approved_emails (email, source, expires_at)
    values (verified_email, 'tester_code', expiry)
    on conflict (email) do update set source = excluded.source, expires_at = excluded.expires_at;
  perform public.refresh_visions_entitlement(p_user_id, verified_email);
  return 'granted';
end
$$;
revoke all on function public.redeem_visions_tester_access(uuid, integer) from public, anon, authenticated;
grant execute on function public.redeem_visions_tester_access(uuid, integer) to service_role;
