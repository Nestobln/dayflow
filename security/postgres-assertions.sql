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
