-- Device cap (migrations/011): a member can turn alerts on for at most push_devices_per_member devices.
insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000003', 'c@example.test');
update public.app_limits set value = 2 where name = 'push_devices_per_member';
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000003', false);
set role authenticated;
do $$ begin
  assert public.push_subscribe_fcm(repeat('a', 30), '{}'::jsonb, 'en'), 'first device';
  assert public.push_subscribe('https://push.example/one', repeat('p', 60), repeat('k', 20), '{}'::jsonb, 'fr'), 'second device';
  assert public.push_subscribe_fcm(repeat('a', 30), '{"x":1}'::jsonb, 'en'), 'saving again on a device already on still works';
  begin
    perform public.push_subscribe_fcm(repeat('b', 30), '{}'::jsonb, 'en');
    raise exception 'a third device was accepted';
  exception when raise_exception then
    if sqlerrm not like 'Alerts are already on for 2 devices%' then raise; end if;
  end;
  begin
    perform public.push_subscribe('https://push.example/two', repeat('p', 60), repeat('k', 20), '{}'::jsonb, 'en');
    raise exception 'a third web device was accepted';
  exception when raise_exception then
    if sqlerrm not like 'Alerts are already on for 2 devices%' then raise; end if;
  end;
  assert public.push_status() = 2, 'still two devices';
  assert public.push_unsubscribe('https://push.example/one'), 'turning one off works';
  assert public.push_subscribe_fcm(repeat('b', 30), '{}'::jsonb, 'en'), 'room again after turning one off';
end $$;
do $$ begin
  begin perform * from public.app_limits; raise exception 'members can read app_limits';
  exception when insufficient_privilege then null; end;
  begin perform public.push_device_room('x'); raise exception 'members can call push_device_room';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.push_subscriptions where user_id = 'cccccccc-0000-0000-0000-000000000003') = 2, 'two rows kept';
end $$;
update public.app_limits set value = 10 where name = 'push_devices_per_member';
delete from auth.users where id = 'cccccccc-0000-0000-0000-000000000003';
select 'PASS push device cap' as result;
