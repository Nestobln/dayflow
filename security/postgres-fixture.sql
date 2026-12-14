-- Synthetic local PostgreSQL only. No production rows or credentials.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
grant usage on schema auth to authenticated, service_role;
create table auth.mfa_factors(user_id uuid,status text);
insert into auth.mfa_factors values('00000000-0000-0000-0000-000000000001','verified');
do $$ declare t text; begin
 foreach t in array array['dashboard_preferences','tasks','meal_plan','dayflow_steps_daily','dayflow_steps_devices'] loop
  execute format('create table public.%I (user_id uuid not null, value text)',t);
  execute format('alter table public.%I enable row level security',t);
  execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  execute format('create policy own_rows on public.%I for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id)',t);
  execute format('insert into public.%I values (''00000000-0000-0000-0000-000000000001'',''fixture A''),(''00000000-0000-0000-0000-000000000002'',''fixture B'')',t);
 end loop;
end $$;

-- Synthetic Health schema columns for existing RPC contract.
alter table public.dayflow_steps_devices add column token_hash text, add column expires_at timestamptz;
update public.dayflow_steps_devices set token_hash='fixture-valid-hash',expires_at=now()+interval '1 day' where user_id='00000000-0000-0000-0000-000000000001';
update public.dayflow_steps_devices set token_hash='fixture-expired-hash',expires_at=now()-interval '1 day' where user_id='00000000-0000-0000-0000-000000000002';
alter table public.dayflow_steps_daily add column day date,add column steps integer,add column updated_at timestamptz,add unique(user_id,day);
grant select,insert,update,delete on public.dayflow_steps_devices,public.dayflow_steps_daily to service_role;
