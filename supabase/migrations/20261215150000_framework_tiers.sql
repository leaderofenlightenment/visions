-- Apply after os_journal. Only the 21 core questions are freely editable.
-- Compare changed keys so expired accounts retain all earlier answers.
create or replace function public.protect_expansion_answers() returns trigger language plpgsql security invoker set search_path='' as $$
declare previous jsonb := '{}'::jsonb;
begin
  if current_user <> 'authenticated' then return new; end if;
  if tg_op = 'UPDATE' then previous := old.answers; end if;
  if exists (select 1 from jsonb_each(new.answers) n full join jsonb_each(previous) p using(key)
    where coalesce(n.key,p.key) !~ '^(V|I|S|INS|O|N|SYS)-(MIND|BODY|SOUL)-1$' and n.value is distinct from p.value)
    and not exists(select 1 from public.profiles where user_id=auth.uid() and plan_tier='annual_333' and plan_expires_at>statement_timestamp())
  then raise exception 'Expansion Codex required' using errcode='42501'; end if;
  return new;
end $$;
