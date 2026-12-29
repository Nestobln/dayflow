-- V43 candidate, not applied to production. Atomic per-user quota.
begin;
create schema if not exists dayflow_security;
revoke all on schema dayflow_security from public, anon, authenticated;
grant usage on schema dayflow_security to service_role;
create table if not exists dayflow_security.api_limits (
  subject uuid not null,
  endpoint text not null,
  bucket timestamptz not null,
  hits integer not null check (hits>0),
  primary key(subject,endpoint)
);
alter table dayflow_security.api_limits enable row level security;
revoke all on dayflow_security.api_limits from public, anon, authenticated;
grant select,insert,update,delete on dayflow_security.api_limits to service_role;
create or replace function public.dayflow_rate_limit(p_subject uuid,p_endpoint text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare quota integer; bucket_start timestamptz; accepted integer;
begin
  quota := case p_endpoint
    when 'assistant' then 15 when 'gmail' then 30 when 'gmx' then 30
    when 'parcel' then 30 when 'dhl' then 20 when 'steps-pair' then 3
    when 'steps-sync' then 15 when 'diagnostic' then 5 else 0 end;
  if p_subject is null or quota=0 then return false; end if;
  bucket_start := pg_catalog.date_trunc('minute',pg_catalog.now());
  insert into dayflow_security.api_limits as l(subject,endpoint,bucket,hits)
  values(p_subject,p_endpoint,bucket_start,1)
  on conflict(subject,endpoint) do update set
    bucket=excluded.bucket,
    hits=case when l.bucket<excluded.bucket then 1 else l.hits+1 end
  where l.bucket<excluded.bucket or (l.bucket=excluded.bucket and l.hits<quota)
  returning hits into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.dayflow_rate_limit(uuid,text) from public,anon,authenticated;
grant execute on function public.dayflow_rate_limit(uuid,text) to service_role;
-- V51: a global, UTC-day cap for the optional Cloudflare Workers AI image feature.
-- Reuses the existing RLS-protected quota table; no new user data or tables.
create or replace function public.dayflow_food_image_limit()
returns boolean language plpgsql security invoker set search_path='' as $$
declare bucket_start timestamptz; accepted integer;
begin
  bucket_start := pg_catalog.date_trunc('day',pg_catalog.now(),'UTC');
  insert into dayflow_security.api_limits as l(subject,endpoint,bucket,hits)
  values('00000000-0000-0000-0000-000000000000'::uuid,'food-image-global-daily',bucket_start,1)
  on conflict(subject,endpoint) do update set
    bucket=excluded.bucket,
    hits=case when l.bucket<excluded.bucket then 1 else l.hits+1 end
  where l.bucket<excluded.bucket or (l.bucket=excluded.bucket and l.hits<20)
  returning hits into accepted;
  return accepted is not null;
end;
$$;
revoke all on function public.dayflow_food_image_limit() from public,anon,authenticated;
grant execute on function public.dayflow_food_image_limit() to service_role;
commit;
-- Only one row per user/endpoint; no minute-by-minute history.
