-- "I saw it in stock" from the app: a signed-in member whose Cardstead account is linked to Discord sends a store sighting.
-- Run once in Supabase > SQL Editor, after 002-discord-drops.sql. Safe to run again.
-- The app only queues the sighting. The Discord publisher (every minute) checks it with the same rules as /report
-- (Discord account at least 7 days old, a link, a known region) and posts it in #report-a-drop, where a second member
-- confirms it before it becomes an alert. Nothing reaches the drop channels without that confirmation.
create table if not exists public.app_drop_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  discord_user_id text not null,
  product text not null check (char_length(product) between 4 and 160),
  store text not null check (char_length(store) between 2 and 100),
  region text not null check (char_length(region) <= 40),
  chain text check (chain is null or char_length(chain) <= 40),
  city text check (city is null or char_length(city) <= 80),
  link text not null check (link ~ '^https://' and char_length(link) <= 500),
  price_cad numeric(10,2) check (price_cad is null or (price_cad > 0 and price_cad <= 20000)),
  lang text not null default 'EN' check (lang in ('EN','FR','JP')),
  status text not null default 'queued' check (status in ('queued','sent','refused')),
  outcome text,
  created_at timestamptz not null default now()
);
create index if not exists app_drop_reports_queued on public.app_drop_reports (created_at) where status = 'queued';
alter table public.app_drop_reports enable row level security;
revoke all on public.app_drop_reports from public, anon, authenticated;

insert into public.app_limits (name, value, note) values
  ('app_reports_per_day', 5, 'Most "I saw it in stock" sightings one member can send from the app in 24 hours.')
on conflict (name) do nothing;

create or replace function public.app_report_drop(p_product text, p_store text, p_region text, p_chain text, p_city text, p_link text, p_price numeric, p_lang text)
returns uuid language plpgsql security definer set search_path = public as $$
declare d text; n int; cap int; rid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select discord_user_id into d from public.discord_links where user_id = auth.uid();
  if d is null then raise exception 'Link Discord first (Settings, Discord alerts)'; end if;
  select coalesce((select value from public.app_limits where name = 'app_reports_per_day'), 5) into cap;
  select count(*) into n from public.app_drop_reports where user_id = auth.uid() and created_at > now() - interval '1 day';
  if n >= cap then raise exception 'You already sent % sightings today', cap; end if;
  insert into public.app_drop_reports(user_id, discord_user_id, product, store, region, chain, city, link, price_cad, lang)
  values (auth.uid(), d, btrim(p_product), btrim(p_store), p_region, nullif(btrim(coalesce(p_chain, '')), ''),
          nullif(btrim(coalesce(p_city, '')), ''), btrim(p_link), p_price, upper(coalesce(nullif(p_lang, ''), 'EN')))
  returning id into rid;
  return rid;
end $$;
revoke all on function public.app_report_drop(text,text,text,text,text,text,numeric,text) from public, anon;
grant execute on function public.app_report_drop(text,text,text,text,text,text,numeric,text) to authenticated;
