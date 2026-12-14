-- V43 candidate. Test on isolated database; no production changes in this file.
begin;
create or replace function public.dayflow_steps_ingest(p_hash text,p_rows jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare uid uuid;
begin
  select user_id into uid from public.dayflow_steps_devices where token_hash=p_hash and expires_at>now() for update;
  if uid is null then return false; end if;
  -- An authenticated device is rate limited; no quota rows are created for invalid tokens.
  if not public.dayflow_rate_limit(uid,'steps-sync') then
    raise sqlstate 'PT429' using message='Sync rate limit reached';
  end if;
  insert into public.dayflow_steps_daily(user_id,day,steps,updated_at)
  select uid,(x->>'date')::date,(x->>'steps')::integer,now() from jsonb_array_elements(p_rows) x
  on conflict(user_id,day) do update set steps=excluded.steps,updated_at=excluded.updated_at;
  return true;
end;
$$;
revoke all on function public.dayflow_steps_ingest(text,jsonb) from public,anon,authenticated;
grant execute on function public.dayflow_steps_ingest(text,jsonb) to service_role;
commit;
