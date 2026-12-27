-- The cloud backup on a real database: two members never see or change each other's copy, and a second device that is
-- behind can't overwrite a newer one. Leaves no rows behind.
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'backup-a@example.test'),
  ('bbbbbbbb-0000-0000-0000-00000000000b', 'backup-b@example.test');
create function pg_temp.pack(tag text) returns jsonb language sql as $$
  select jsonb_build_object('schema', 5, 'ledger', jsonb_build_object('tag', tag), 'portfolioHistory', '[]'::jsonb,
    'ebayComparables', '[]'::jsonb, 'sealedObservations', '[]'::jsonb, 'alertHub', '[]'::jsonb, 'restockWatch', '{}'::jsonb) $$;

-- No account: neither reading nor saving.
set role anon;
do $$ begin
  begin perform 1 from public.pokeflip_snapshots; raise exception 'anon read the backups';
  exception when insufficient_privilege then null; end;
  begin perform public.pokeflip_save_snapshot(0, '{}'::jsonb); raise exception 'anon saved a backup';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- A saves from a phone, B saves theirs.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);
set role authenticated;
do $$ begin assert public.pokeflip_save_snapshot(0, pg_temp.pack('A phone')) = 1, 'first save is revision 1'; end $$;
reset role;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-00000000000b', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.pokeflip_snapshots) = 0, 'B cannot see the copy of A';
  assert public.pokeflip_save_snapshot(0, pg_temp.pack('B')) = 1, 'B has a copy of their own';
  assert (select array_agg(payload->'ledger'->>'tag') from public.pokeflip_snapshots) = array['B'], 'B sees only their copy';
  -- The table itself takes no writes from a member, not even to their own row.
  begin update public.pokeflip_snapshots set payload = '{}'::jsonb; raise exception 'B wrote to the table';
  exception when insufficient_privilege then null; end;
  begin delete from public.pokeflip_snapshots; raise exception 'B deleted from the table';
  exception when insufficient_privilege then null; end;
  begin insert into public.pokeflip_snapshots (user_id, payload) values ('aaaaaaaa-0000-0000-0000-00000000000a', '{}'::jsonb);
    raise exception 'B wrote a row for A';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- A has two devices. The tablet downloads revision 1 and saves; the phone, still at revision 1, must not overwrite it.
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-00000000000a', false);
set role authenticated;
do $$ declare failed boolean := false; begin
  assert (select payload->'ledger'->>'tag' from public.pokeflip_snapshots) = 'A phone', 'the tablet restores what the phone saved';
  assert public.pokeflip_save_snapshot(1, pg_temp.pack('A tablet')) = 2, 'the tablet saves revision 2';
  begin perform public.pokeflip_save_snapshot(1, pg_temp.pack('A phone, behind'));
  exception when raise_exception then failed := sqlerrm like 'SYNC_CONFLICT%'; end;
  assert failed, 'a device that is behind gets a conflict';
  failed := false;
  begin perform public.pokeflip_save_snapshot(0, pg_temp.pack('A new device'));
  exception when raise_exception then failed := sqlerrm like 'SYNC_CONFLICT%'; end;
  assert failed, 'a new device cannot start over an existing copy';
  assert (select payload->'ledger'->>'tag' from public.pokeflip_snapshots) = 'A tablet', 'the newer copy is still there';
  assert (select revision from public.pokeflip_snapshots) = 2, 'and its revision did not move';
  -- After downloading revision 2 the phone may save again.
  assert public.pokeflip_save_snapshot(2, pg_temp.pack('A phone again')) = 3, 'the phone saves once it is up to date';
  failed := false;
  begin perform public.pokeflip_save_snapshot(3, '{"schema":5}'::jsonb);
  exception when raise_exception then failed := sqlerrm = 'Invalid snapshot'; end;
  assert failed, 'an incomplete copy is refused';
  failed := false;
  begin perform public.pokeflip_save_snapshot(3, pg_temp.pack(repeat('x', 4000001)));
  exception when raise_exception then failed := sqlerrm = 'Invalid snapshot'; end;
  assert failed, 'a copy over 4 MB is refused';
end $$;
reset role;

do $$ begin
  assert (select payload->'ledger'->>'tag' from public.pokeflip_snapshots where user_id = 'bbbbbbbb-0000-0000-0000-00000000000b') = 'B', 'B untouched by everything A did';
end $$;
select set_config('request.jwt.claim.sub', '', false);
delete from auth.users where email like 'backup-%@example.test';
do $$ begin assert (select count(*) from public.pokeflip_snapshots) = 0, 'nothing left behind'; end $$;
