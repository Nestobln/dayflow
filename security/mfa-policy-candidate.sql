-- V43 candidate. Restrict existing authenticated access only if a verified factor is enrolled.
begin;
create schema if not exists dayflow_security;
revoke all on schema dayflow_security from public,anon;
grant usage on schema dayflow_security to authenticated,service_role;
create or replace function dayflow_security.mfa_satisfied()
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when auth.uid() is null then false
    when auth.jwt()->>'aal'='aal2' then true
    when auth.jwt()->>'aal'='aal1' then not exists(
      select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified'
    )
    else false
  end
$$;
revoke all on function dayflow_security.mfa_satisfied() from public,anon;
grant execute on function dayflow_security.mfa_satisfied() to authenticated;
-- Existing per-user policies remain permissive; this additional policy is restrictive.
do $$ declare t text; begin
  foreach t in array array['dashboard_preferences','tasks','meal_plan','dayflow_steps_daily','dayflow_steps_devices'] loop
    execute format('create policy dayflow_mfa_required on public.%I as restrictive for all to authenticated using ((select dayflow_security.mfa_satisfied())) with check ((select dayflow_security.mfa_satisfied()))',t);
  end loop;
end $$;
commit;
