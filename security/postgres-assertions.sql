do $$ begin
 if has_function_privilege('anon','public.dayflow_rate_limit(uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.dayflow_rate_limit(uuid,text)','EXECUTE') then raise exception 'Quota RPC exposed';end if;
 if has_table_privilege('authenticated','dayflow_security.api_limits','SELECT') then raise exception 'Quota data exposed';end if;
end $$;
set role authenticated;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal1"}';
do $$ begin
 if (select count(*) from public.dashboard_preferences)<>0 then raise exception 'MFA bypass';end if;
 begin insert into public.tasks values ('00000000-0000-0000-0000-000000000001','blocked');raise exception 'MFA write bypass';exception when insufficient_privilege then null;end;
end $$;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal2"}';
do $$ begin
 if (select count(*) from public.dashboard_preferences)<>1 then raise exception 'AAL2 access or ownership failure';end if;
 if exists(select 1 from public.dashboard_preferences where value='fixture B') then raise exception 'Cross-account read';end if;
end $$;
set request.jwt.claims='{"sub":"00000000-0000-0000-0000-000000000002","aal":"aal1"}';
do $$ begin
 if (select count(*) from public.dashboard_preferences)<>1 then raise exception 'Unenrolled user blocked';end if;
end $$;
reset role;
set role service_role;
do $$ declare i int;u uuid:='00000000-0000-0000-0000-000000000001';begin
 for i in 1..15 loop if not public.dayflow_rate_limit(u,'assistant') then raise exception 'Premature quota block';end if;end loop;
 if public.dayflow_rate_limit(u,'assistant') then raise exception 'Quota exceeded';end if;
 if not public.dayflow_rate_limit('00000000-0000-0000-0000-000000000002','assistant') then raise exception 'Cross-account quota';end if;
 if not public.dayflow_rate_limit(u,'dhl') then raise exception 'Cross-endpoint quota';end if;
 if public.dayflow_rate_limit(u,'unknown') then raise exception 'Unknown endpoint accepted';end if;
end $$;
reset role;
select 'MFA ownership and quota tests passed' as result;

set role service_role;
do $$ declare i int; rows jsonb:='[{"date":"2026-01-01","steps":123}]';begin
 if public.dayflow_steps_ingest('fixture-invalid-hash',rows) then raise exception 'Invalid device accepted';end if;
 if public.dayflow_steps_ingest('fixture-expired-hash',rows) then raise exception 'Expired device accepted';end if;
 for i in 1..15 loop if not public.dayflow_steps_ingest('fixture-valid-hash',rows) then raise exception 'Valid device rejected';end if;end loop;
 begin perform public.dayflow_steps_ingest('fixture-valid-hash',rows);raise exception 'Health quota bypass';exception when sqlstate 'PT429' then null;end;
 if (select steps from public.dayflow_steps_daily where user_id='00000000-0000-0000-0000-000000000001' and day='2026-01-01')<>123 then raise exception 'Step ingestion regression';end if;
end $$;
reset role;
select 'Health RPC quota and device authorization passed' as result;

-- V51: the optional image generator has a hard daily shared cap, reset in UTC.
do $$ begin
 if has_function_privilege('anon','public.dayflow_food_image_limit()','EXECUTE') or has_function_privilege('authenticated','public.dayflow_food_image_limit()','EXECUTE') then raise exception 'Image quota RPC exposed';end if;
 if not has_function_privilege('service_role','public.dayflow_food_image_limit()','EXECUTE') then raise exception 'Food-image quota not callable by service role';end if;
end $$;
set role service_role;
do $$ declare i int;begin
 for i in 1..20 loop if not public.dayflow_food_image_limit() then raise exception 'Premature image quota denial';end if;end loop;
 if public.dayflow_food_image_limit() then raise exception 'Image daily cap exceeded';end if;
 update dayflow_security.api_limits set bucket=bucket-interval '1 day' where endpoint='food-image-global-daily';
 if not public.dayflow_food_image_limit() then raise exception 'Image UTC daily cap did not reset';end if;
end $$;
reset role;
select 'Food image global daily quota, rollover and grants passed' as result;
