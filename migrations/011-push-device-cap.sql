-- Cardstead: at most a set number of alert devices per member (audit 5 December 2026). Run once after 005-push-fcm.sql.
-- Safe to run again.
-- Before: push_subscribe and push_subscribe_fcm added a row for every new browser endpoint or app token, with no limit,
-- so one account could fill push_subscriptions and make the sender work through thousands of devices per drop.
-- Now a member can have alerts on for at most push_devices_per_member devices (default 10). Saving again on a device
-- that is already on, or turning one off, always works. Change the cap here, no code change needed:
--   update public.app_limits set value = 5 where name = 'push_devices_per_member';

create table if not exists public.app_limits (
  name text primary key,
  value int not null check (value between 0 and 1000),
  note text
);
alter table public.app_limits enable row level security;
revoke all on public.app_limits from public, anon, authenticated;
insert into public.app_limits (name, value, note) values
  ('push_devices_per_member', 10, 'Most devices (browsers or app installs) one member can turn drop and price alerts on for.')
on conflict (name) do nothing;

-- Raises when this member is at the cap and p_endpoint is not already one of their devices. The lock makes two saves
-- at the same moment wait for each other, so they cannot both pass the count.
create or replace function public.push_device_room(p_endpoint text)
returns void language plpgsql security definer set search_path = '' as $$
declare cap int;
begin
  perform pg_advisory_xact_lock(hashtext('push-devices:' || auth.uid()::text));
  if exists (select 1 from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid()) then return; end if;
  cap := coalesce((select value from public.app_limits where name = 'push_devices_per_member'), 10);
  if (select count(*) from public.push_subscriptions where user_id = auth.uid()) >= cap then
    raise exception 'Alerts are already on for % devices, the most for one account. Turn them off on a device you no longer use, then try again.', cap;
  end if;
end $$;
revoke all on function public.push_device_room(text) from public, anon, authenticated;

-- Same as 004, with the device cap.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb, p_lang text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  perform public.push_device_room(p_endpoint);
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, prefs, lang)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_prefs, '{}'::jsonb), coalesce(nullif(p_lang, ''), 'en'))
  on conflict (endpoint) do update set user_id = auth.uid(), p256dh = excluded.p256dh, auth = excluded.auth,
    prefs = excluded.prefs, lang = excluded.lang, fails = 0;
  return true;
end $$;

-- Same as 005, with the device cap.
create or replace function public.push_subscribe_fcm(p_token text, p_prefs jsonb, p_lang text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_token is null or length(p_token) not between 20 and 500 or p_token !~ '^[A-Za-z0-9_:\-]+$' then raise exception 'invalid device token'; end if;
  perform public.push_device_room('fcm:' || p_token);
  insert into public.push_subscriptions (user_id, kind, endpoint, prefs, lang)
  values (auth.uid(), 'fcm', 'fcm:' || p_token, coalesce(p_prefs, '{}'::jsonb), coalesce(nullif(p_lang, ''), 'en'))
  on conflict (endpoint) do update set user_id = auth.uid(), prefs = excluded.prefs, lang = excluded.lang, fails = 0;
  return true;
end $$;

do $$
declare f text;
begin
  foreach f in array array['push_subscribe(text,text,text,jsonb,text)','push_subscribe_fcm(text,jsonb,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
