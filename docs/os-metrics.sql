-- Operator-only aggregate report. Run in the Supabase SQL editor after the OS migration.
-- No journal content is selected. A saved day measures engagement, not a visit.
with counts as (
  select owner_id, count(*) filter(where length(trim(answers->>(m||'-'||d||'-1')))>0) as core,
    count(*) filter(where m='V' and length(trim(answers->>(m||'-'||d||'-1')))>0) as first_three
  from public.visions_frameworks
  cross join unnest(array['V','I','S','INS','O','N','SYS']) m
  cross join unnest(array['MIND','BODY','SOUL']) d
  group by owner_id
), activity as (
  select owner_id, count(*) filter(where slot like 'day-%') as days_saved,
    bool_or(slot like 'draft-%') as drafted
  from public.os_records group by owner_id
)
select count(*) as confirmed_accounts,
  count(*) filter(where first_three=3) as three_answers,
  count(*) filter(where core=21) as book_eligible,
  count(*) filter(where days_saved>0) as saved_day,
  count(*) filter(where days_saved>=2) as multiple_dates,
  count(*) filter(where drafted) as saved_skill_draft,
  count(*) filter(where plan_tier='annual_333' and plan_expires_at>now()) as annual_including_referrals
from auth.users u left join counts c on c.owner_id=u.id
left join activity a on a.owner_id=u.id left join public.profiles p on p.user_id=u.id
where email_confirmed_at is not null;

-- New service requests for manual review. No buyer or account identifiers in this summary.
select kind,count(*) as requests,min(created_at) as oldest from public.os_requests group by kind;
