-- Run after groups.sql, community.sql and world_ranks_v2.sql in a disposable database.
begin;
set local role anon;
do $$
declare
  mine text := repeat('a',64);
  other text := repeat('b',64);
  summary jsonb;
begin
  assert not has_table_privilege('anon','private.world_scores_v2','select');
  assert not has_table_privilege('authenticated','private.world_scores_v2','select');
  assert not has_function_privilege('authenticated','public.world_board_v2(text,integer,text,integer,text)','execute');
  assert public.world_board_v2('list',5)='{"board":5,"me":null,"players":[]}'::jsonb;
  assert public.world_board_v2('list',100)='{"board":100,"me":null,"players":[]}'::jsonb;

  summary := public.world_board_v2('share',5,mine,3200,'כוכב');
  assert summary->'me' = summary->'players'->0;
  assert summary->'me'->>'nickname'='כוכב';
  assert summary->'me'->>'country' is null;
  assert not ((summary->'me') ?| array['owner_hash','device','shared_at']);
  assert position(mine in summary::text)=0;
  assert public.world_board_v2('list',5)->>'me' is null;
  assert public.world_board_v2('list',5,other)->>'me' is null;
  assert jsonb_array_length(public.world_board_v2('list',100)->'players')=0;

  summary := public.world_board_v2('share',100,mine,1100000);
  assert summary->'me'->>'best'='1100000';
  assert summary->'me'->>'number'<>public.world_board_v2('list',5,mine)->'me'->>'number';
  assert public.world_board_v2('share',5,other,3200)->'me'->>'rank'='1';
  assert public.world_board_v2('share',5,mine,6000,'Arrow')->'me'->>'best'='3200';
  assert public.world_board_v2('share',5,mine,3190,'Arrow')->'me'->>'best'='3190';
  assert public.world_board_v2('list',5,other)->'me'->>'rank'='2';
  assert public.world_board_v2('list',100,mine)->'me'->>'best'='1100000';
  perform public.world_board('share',mine,12000);
  assert public.world_board('list',mine)->'me'->>'best'='12000';
  assert public.world_board_v2('remove',5,mine)->>'me' is null;
  assert public.world_board_v2('list',100,mine)->'me'->>'best'='1100000';
  assert public.world_board('list',mine)->'me'->>'best'='12000';

  for i in 1..24 loop
    perform public.world_board_v2('share',100,lpad(i::text,64,'0'),1010000+i);
  end loop;
  summary := public.world_board_v2('list',100,mine);
  assert jsonb_array_length(summary->'players')=20 and summary->'me'->>'rank'='25';
  assert summary->'players'->19->>'best'='1010020';

  begin perform public.world_board_v2('share',5,other,2999); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board_v2('share',100,other,1009999); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board_v2('list',1000); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board_v2('share',10,other,12000); assert false;
    exception when raise_exception then null; end;
end $$;
reset role;
update private.world_scores_v2 set shared_at=now()-interval '91 days' where board=5;
set local role anon;
do $$begin
  assert jsonb_array_length(public.world_board_v2('list',5)->'players')=0;
  assert jsonb_array_length(public.world_board_v2('list',100)->'players')=20;
end $$;
rollback;
