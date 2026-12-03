-- Cardstead: honest shop-check coverage on the Drops page (audit 3 December 2026). Run once after 008-restock-feed.sql
-- (and 006-checker-key.sql). Safe to run again.
-- Before: the feed counted a shop only if its LATEST answer was 200 or 304, so one round of refusals made the page say
-- checks had stopped, and one shop read was enough to look "live". Now every shop keeps the time of its last successful
-- read (last_read_at: the catalogue, 200, or "unchanged", 304), which a refusal or an error never moves, and the feed
-- says how many of the shops being checked were read in the past hour.

alter table public.shop_check_state add column if not exists last_read_at timestamptz;
-- Rows from before this column: the best known successful read.
update public.shop_check_state
set last_read_at = greatest(last_ok_at, case when last_status = 304 then last_checked_at end)
where last_read_at is null;

-- Same as 006, plus last_read_at (only changed when the checker sends it, i.e. on a successful read).
create or replace function public.checker_save_state(p_key text, p_row jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare r public.shop_check_state;
begin
  perform public.checker_auth(p_key);
  r := jsonb_populate_record(null::public.shop_check_state, p_row);
  insert into public.shop_check_state as s (host, etag, last_checked_at, last_ok_at, last_read_at, last_status, fails, backoff_until)
  values (r.host, r.etag, r.last_checked_at, r.last_ok_at, r.last_read_at, r.last_status, coalesce(r.fails, 0), r.backoff_until)
  on conflict (host) do update set
    etag = case when p_row ? 'etag' then excluded.etag else s.etag end,
    last_checked_at = coalesce(excluded.last_checked_at, s.last_checked_at),
    last_ok_at = case when p_row ? 'last_ok_at' then excluded.last_ok_at else s.last_ok_at end,
    last_read_at = case when p_row ? 'last_read_at' then excluded.last_read_at else s.last_read_at end,
    last_status = coalesce(excluded.last_status, s.last_status),
    fails = case when p_row ? 'fails' then excluded.fails else s.fails end,
    backoff_until = case when p_row ? 'backoff_until' then excluded.backoff_until else s.backoff_until end;
end $$;
revoke all on function public.checker_save_state(text, jsonb) from public, authenticated;
grant execute on function public.checker_save_state(text, jsonb) to anon; -- as in 006: the key is checked inside

-- Same as 008 except the three check fields:
--   checked_at     the newest successful read of any shop (never moved by a refusal or an error)
--   shops_checked  shops read successfully in the past hour
--   shops_total    shops the checker has tried in the past 7 days (the shop list as the checker sees it)
create or replace function public.restock_feed()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'checked_at', (select max(last_read_at) from public.shop_check_state),
    'shops_checked', (select count(*) from public.shop_check_state where last_read_at > now() - interval '1 hour'),
    'shops_total', (select count(*) from public.shop_check_state where last_checked_at > now() - interval '7 days'),
    'items', coalesce((
      select jsonb_agg(to_jsonb(f) order by f.seen_at desc)
      from (
        select * from (
          -- The newest sighting of each product page: in stock, or sold out since.
          select distinct on (e.store_key, e.product_key, e.url)
            e.product_key as product, e.product_name as name, e.product_lang as lang, e.store_key as store, e.store_name, e.city, e.url,
            e.price_cad, e.in_stock, e.first_seen_at as seen_at, e.market_cad, e.market_as_of, e.image_url as image
          from public.drop_events e
          where e.source = 'shop_check' and e.seller = 'store' and e.first_seen_at > now() - interval '7 days'
          order by e.store_key, e.product_key, e.url, e.first_seen_at desc, e.created_at desc
        ) newest
        order by newest.seen_at desc
        limit 120
      ) f), '[]'::jsonb))
$$;
revoke all on function public.restock_feed() from public;
grant execute on function public.restock_feed() to anon, authenticated;
