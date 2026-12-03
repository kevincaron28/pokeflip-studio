-- Honest coverage (migrations/010): a refusal never moves the last successful read; the feed says N of the shops tried.
delete from public.drop_events;
delete from public.shop_check_state;
insert into public.shop_check_state (host, last_checked_at, last_ok_at, last_read_at, last_status) values
  ('a.example.ca', now() - interval '5 minutes',  now() - interval '3 hours', now() - interval '5 minutes', 304), -- unchanged: read
  ('b.example.ca', now(),                         now() - interval '3 hours', now() - interval '20 minutes', 429), -- refused now, read 20 min ago
  ('c.example.ca', now() - interval '2 hours',    now() - interval '2 hours', now() - interval '2 hours', 200),  -- read, but not this hour
  ('d.example.ca', now() - interval '1 minute',   null,                       null, 0),                           -- never answered
  ('old.example.ca', now() - interval '30 days',  now() - interval '30 days', now() - interval '30 days', 200);  -- no longer checked

set role anon;
do $$
declare f jsonb := public.restock_feed();
begin
  if f->>'shops_checked' <> '2' then raise exception 'a and b were read in the past hour: %', f; end if;
  if f->>'shops_total' <> '4' then raise exception 'four shops tried this week: %', f; end if;
  if (f->>'checked_at')::timestamptz < now() - interval '6 minutes'
     or (f->>'checked_at')::timestamptz > now() - interval '4 minutes' then raise exception 'checked_at is the last successful read: %', f; end if;
end $$;
reset role;

-- The checker's save: a refusal (no last_read_at sent) keeps the last read; a read moves it.
insert into public.checker_keys (label, token_hash) values ('coverage-test', encode(sha256(convert_to(repeat('c', 64), 'UTF8')), 'hex'));
select public.checker_save_state(repeat('c', 64), jsonb_build_object('host', 'b.example.ca', 'last_checked_at', now(), 'last_status', 429, 'fails', 2));
do $$ begin
  if (select last_read_at from public.shop_check_state where host = 'b.example.ca') > now() - interval '19 minutes'
    then raise exception 'a refusal moved last_read_at'; end if;
end $$;
select public.checker_save_state(repeat('c', 64), jsonb_build_object('host', 'b.example.ca', 'last_checked_at', now(), 'last_read_at', now(), 'last_status', 304, 'fails', 0));
do $$ begin
  if (select last_read_at from public.shop_check_state where host = 'b.example.ca') < now() - interval '1 minute'
    then raise exception 'a read did not move last_read_at'; end if;
end $$;
delete from public.checker_keys where label = 'coverage-test';
select 'PASS shop read coverage' as result;
