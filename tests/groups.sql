-- Run after database/groups.sql on an isolated test database with auth.uid().
-- All examples use synthetic identifiers. The transaction is rolled back.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;

create function pg_temp.reject_call(op text, token text, client text, ms integer default null)
returns void language plpgsql security invoker as $$
begin
  begin
    perform public.play_group(op, token, client, ms);
  exception when others then
    -- Syntax errors or missing objects must never be mistaken for a rejection.
    if left(sqlstate,2) = '42' and sqlstate <> '42501' then raise; end if;
    return;
  end;
  raise exception 'Expected % to be rejected', op;
end $$;

set local role anon;
do $$
declare
  token text := repeat('a',64);
  owner_key text := repeat('b',64);
  guest_key text := repeat('c',64);
  outsider text := repeat('d',64);
  result jsonb;
  member integer;
begin
  assert not has_table_privilege(current_user, 'private.rooms', 'select,insert,update,delete');
  assert not has_table_privilege(current_user, 'private.players', 'select,insert,update,delete');
  assert not has_table_privilege(current_user, 'private.daily_usage', 'select,insert,update,delete');
  perform pg_temp.reject_call('create','abc',owner_key);
  perform pg_temp.reject_call('create',token,repeat('Z',64));
  perform pg_temp.reject_call('join',token,guest_key);
  result := public.play_group('create',token,owner_key);
  assert result->'owner' = 'true'::jsonb and jsonb_typeof(result->'me') = 'number';
  assert (result->>'expires')::timestamptz = now() + interval '30 days';
  assert jsonb_array_length(result->'players') = 1;
  assert result->'players'->0 = jsonb_build_object('number',result->'me','best',null,'count',0);
  perform pg_temp.reject_call('create',token,guest_key);
  perform pg_temp.reject_call('list',token,outsider);
  perform pg_temp.reject_call('score',token,outsider,35000);
  perform pg_temp.reject_call('delete',token,outsider);
  perform pg_temp.reject_call('leave',token,owner_key);
  perform pg_temp.reject_call('unknown',token,owner_key);
  perform pg_temp.reject_call('score',token,owner_key,-1);
  perform pg_temp.reject_call('score',token,owner_key);

  result := public.play_group('join',token,guest_key);
  member := (result->>'me')::integer;
  assert result->'owner' = 'false'::jsonb and jsonb_array_length(result->'players') = 2;
  perform pg_temp.reject_call('delete',token,guest_key);
  perform public.play_group('score',token,guest_key,52000);
  perform public.play_group('score',token,guest_key,38000);
  perform public.play_group('score',token,guest_key,45000);
  result := public.play_group('list',token,owner_key);
  assert member <> (result->>'me')::integer;
  assert result->'players' @> jsonb_build_array(jsonb_build_object('number',member,'best',38000,'count',3));
  assert result->'players' @> jsonb_build_array(jsonb_build_object('number',result->'me','best',null,'count',0));
  assert position(token in result::text) = 0 and position(guest_key in result::text) = 0;
  assert public.play_group('leave',token,guest_key) = '{}'::jsonb;
  perform pg_temp.reject_call('list',token,guest_key);
  perform pg_temp.reject_call('score',token,guest_key,99000);
  assert jsonb_array_length(public.play_group('list',token,owner_key)->'players') = 1;
  assert public.play_group('delete',token,owner_key) = '{}'::jsonb;
  perform pg_temp.reject_call('join',token,outsider);
  perform pg_temp.reject_call('list',token,owner_key);
end $$;

set local role authenticated;
do $$
declare
  token text := repeat('e',64);
  first_key text := repeat('4',64);
  second_key text := repeat('5',64);
  result jsonb;
  owner_number integer;
begin
  assert not has_table_privilege(current_user, 'private.rooms', 'select,insert,update,delete');
  assert not has_table_privilege(current_user, 'private.players', 'select,insert,update,delete');
  assert not has_table_privilege(current_user, 'private.daily_usage', 'select,insert,update,delete');
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
  result := public.play_group('create',token,first_key);
  owner_number := (result->>'me')::integer;
  result := public.play_group('score',token,second_key,72000);
  assert result->'owner' = 'true'::jsonb and (result->>'me')::integer = owner_number;

  -- Switching accounts on one device must not inherit the owner's membership.
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
  perform pg_temp.reject_call('list',token,first_key);
  result := public.play_group('join',token,first_key);
  assert result->'owner' = 'false'::jsonb and (result->>'me')::integer <> owner_number;
  perform pg_temp.reject_call('delete',token,second_key);
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
  result := public.play_group('list',token,first_key);
  assert jsonb_array_length(result->'players') = 2;
  assert position(auth.uid()::text in result::text) = 0;
  assert public.play_group('delete',token,second_key) = '{}'::jsonb;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
  perform pg_temp.reject_call('list',token,first_key);
end $$;

select public.count_practice('start');
set local role anon;
set local request.jwt.claim.sub = '';
select public.count_practice('start');
select public.count_practice('finish');
select public.count_practice('study');
do $$
begin
  perform public.count_practice('other');
  raise exception 'Unknown practice events must not be counted' using errcode = 'P0004';
exception when raise_exception or invalid_parameter_value or check_violation then null;
end $$;
reset role;
do $$
begin
  assert not exists (select from private.rooms);
  assert not exists (select from private.players);
  assert (select jsonb_object_agg(event,hits) from private.daily_usage
          where day=(now() at time zone 'UTC')::date) = '{"start":2,"finish":1,"study":1}'::jsonb;
end $$;
rollback;
