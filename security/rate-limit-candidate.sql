-- V43 candidate, not applied to production. Atomic per-user quota, no client access.
begin;
create schema if not exists dayflow_security;
revoke all on schema dayflow_security from public, anon, authenticated;
grant usage on schema dayflow_security to service_role;
create table if not exists dayflow_security.api_limits (
  subject uuid not null,
  endpoint text not null,
  bucket timestamptz not null,
  hits integer not null check (hits>0),
  primary key(subject,endpoint,bucket)
);
alter table dayflow_security.api_limits enable row level security;
revoke all on dayflow_security.api_limits from public, anon, authenticated;
grant select,insert,update,delete on dayflow_security.api_limits to service_role;
create or replace function public.dayflow_rate_limit(p_subject uuid,p_endpoint text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  quota integer;
  bucket_start timestamptz;
  accepted integer;
begin
  quota := case p_endpoint
    when 'assistant' then 15
    when 'gmail' then 30
    when 'gmx' then 30
    when 'parcel' then 30
    when 'dhl' then 20
    when 'steps-pair' then 3
    else 0 end;
  if p_subject is null or quota=0 then return false; end if;
  bucket_start := pg_catalog.date_trunc('minute',pg_catalog.now());
  insert into dayflow_security.api_limits as l(subject,endpoint,bucket,hits)
  values(p_subject,p_endpoint,bucket_start,1)
  on conflict(subject,endpoint,bucket) do update set hits=l.hits+1
  where l.hits<quota returning hits into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.dayflow_rate_limit(uuid,text) from public,anon,authenticated;
grant execute on function public.dayflow_rate_limit(uuid,text) to service_role;
commit;
-- Retention: schedule cleanup after verifying the existing free project cron support.
-- delete from dayflow_security.api_limits where bucket < now()-interval '1 day';
