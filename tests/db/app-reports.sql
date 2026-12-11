-- "I saw it in stock" (migrations/012): only a signed-in member linked to Discord can queue a sighting, at most app_reports_per_day a day.
insert into auth.users (id, email) values ('dddddddd-0000-0000-0000-000000000004', 'd@example.test'), ('eeeeeeee-0000-0000-0000-000000000005', 'e@example.test');
insert into public.discord_links (user_id, discord_user_id) values ('dddddddd-0000-0000-0000-000000000004', '700000000000000000');
update public.app_limits set value = 2 where name = 'app_reports_per_day';
set role authenticated;
select set_config('request.jwt.claim.sub', 'eeeeeeee-0000-0000-0000-000000000005', false);
do $$ begin
  begin perform public.app_report_drop('Destined Rivals ETB', 'Walmart', 'qc-montreal', 'walmart', null, 'https://www.walmart.ca/x', 64.97, 'EN');
    raise exception 'an account without Discord queued a sighting';
  exception when raise_exception then if sqlerrm not like 'Link Discord first%' then raise; end if; end;
end $$;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-000000000004', false);
do $$ begin
  assert public.app_report_drop('Destined Rivals ETB', 'Walmart', 'qc-montreal', 'walmart', ' ', 'https://www.walmart.ca/x', 64.97, 'en') is not null, 'first sighting';
  assert public.app_report_drop('Destined Rivals ETB', 'EB Games', 'qc-montreal', '', null, 'https://www.ebgames.ca/x', null, null) is not null, 'second sighting';
  begin perform public.app_report_drop('Destined Rivals ETB', 'Costco', 'qc-montreal', 'costco', null, 'https://www.costco.ca/x', null, 'EN');
    raise exception 'a third sighting was accepted';
  exception when raise_exception then if sqlerrm not like 'You already sent 2 sightings today%' then raise; end if; end;
  begin perform * from public.app_drop_reports; raise exception 'members can read app_drop_reports';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.app_drop_reports where discord_user_id = '700000000000000000' and status = 'queued') = 2, 'two queued under the linked Discord id';
  assert (select count(*) from public.app_drop_reports where city is null and lang = 'EN') = 2, 'blank city and language cleaned';
  assert (select count(*) from public.app_drop_reports where chain is null) = 1, 'empty chain stored as none';
end $$;
update public.app_limits set value = 5 where name = 'app_reports_per_day';
delete from auth.users where id in ('dddddddd-0000-0000-0000-000000000004', 'eeeeeeee-0000-0000-0000-000000000005');
do $$ begin assert (select count(*) from public.app_drop_reports) = 0, 'deleting the account removes its sightings'; end $$;
select 'PASS app reports' as result;
