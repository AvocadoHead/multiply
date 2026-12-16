-- Disposable database only. Install groups.sql, community.sql, world_ranks_v2.sql
-- then both world_agents and agent_details migrations first.
begin;
set local role anon;
do $$
declare
  human text := repeat('a',64);
  agent text := 'agent:' || human;
  other text := 'agent:' || repeat('b',64);
  size integer;
  minimum integer;
  invalid text;
  value integer;
  people jsonb;
  robots jsonb;
begin
  assert not has_table_privilege('anon','private.agent_scores','select,insert,update,delete');
  assert not has_table_privilege('authenticated','private.agent_scores','select,insert,update,delete');
  assert not has_function_privilege('authenticated','public.world_board_agents(text,integer,text,integer,text,text,text)','execute');
  assert not has_function_privilege('authenticated','private.world_board_agents(text,integer,text,integer,text)','execute');
  assert not has_function_privilege('anon','private.world_board_agents(text,integer,text,integer,text)','execute');
  assert not has_function_privilege('authenticated','private.agent_ranking(text,integer,text,integer,text,text,text)','execute');
  assert (select relrowsecurity from pg_class where oid='private.agent_scores'::regclass);

  -- A human at exactly 200 ms per unique pair qualifies. A faster score
  -- must fail on both legacy APIs, even when updating an existing entry.
  for size,minimum in values (5,3000),(10,11000),(100,1010000) loop
    people := case when size=10 then public.world_board('share',human,minimum,'Star','IL')
      else public.world_board_v2('share',size,human,minimum,'Star') end;
    assert (people->'me'->>'best')::integer=minimum and people->'me'->>'rank'='1';
    begin
      if size=10 then perform public.world_board('share',human,minimum-1);
      else perform public.world_board_v2('share',size,human,minimum-1); end if;
      assert false;
    exception when raise_exception then null; end;

    -- Even a slow agent and a human with the same underlying hex digits
    -- have disjoint capabilities. No division is inferred from the time.
    begin
      if size=10 then perform public.world_board('share',agent,minimum*2);
      else perform public.world_board_v2('share',size,agent,minimum*2); end if;
      assert false;
    exception when raise_exception then null; end;
    begin perform public.world_board_agents('share',size,human,minimum*2); assert false;
      exception when raise_exception then null; end;
    assert public.world_board_agents('list',size)=jsonb_build_object('board',size,'players','[]'::jsonb,'me',null);
    robots := public.world_board_agents('share',size,agent,minimum*2,'Orbit');
    assert robots->'me'=robots->'players'->0;
    assert robots->'me'=jsonb_build_object('number',(robots->'me'->>'number')::integer,
      'best',minimum*2,'nickname','Orbit','country',null,'rank',1);
    assert position(human in robots::text)=0;
    assert public.world_board_agents('list',size)->>'me' is null;
    assert public.world_board_agents('list',size,other)->>'me' is null;
    assert public.world_board_agents('share',size,other,minimum*2)->'me'->>'rank'='1';
    assert (public.world_board_agents('share',size,agent,minimum*3)->'me'->>'best')::integer=minimum*2;
    robots := public.world_board_agents('share',size,other,1);
    assert robots->'players'->0->>'best'='1' and robots->'players'->1->>'rank'='2';
    assert public.world_board_agents('list',size,agent)->'me'->>'rank'='2';
    assert people=case when size=10 then public.world_board('list',human)
      else public.world_board_v2('list',size,human) end;
    assert jsonb_array_length(public.world_board_agents('remove',size,other)->'players')=1;
    assert public.world_board_agents('list',size,agent)->'me'->>'rank'='1';
  end loop;

  foreach invalid in array array[null,'agent:','agent:'||repeat('x',64),agent||'0',human] loop
    begin perform public.world_board_agents('share',10,invalid,45000); assert false;
      exception when raise_exception then null; end;
    begin perform public.world_board_agents('remove',10,invalid); assert false;
      exception when raise_exception then null; end;
  end loop;
  foreach value in array array[null,0,-1,1000000000] loop
    begin perform public.world_board_agents('share',10,other,value); assert false;
      exception when raise_exception then null; end;
  end loop;
  foreach invalid in array array['a@b','Multiplyer5','12345',repeat('x',19)] loop
    begin perform public.world_board_agents('share',10,other,45000,invalid); assert false;
      exception when raise_exception then null; end;
  end loop;
  begin perform public.world_board_agents('list',1000); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board_agents('unknown',10,agent); assert false;
    exception when raise_exception then null; end;

  robots := public.world_board_agents('share',10,agent,22000,'Orbit','Model 4.2 Mini','computer');
  assert robots->'me'->>'model'='Model 4.2 Mini' and robots->'me'->>'method'='computer';
  assert robots->'me'=public.world_board_agents('list',10)->'players'->0;
  assert not ((public.world_board('list',human)->'me') ?| array['model','method']);
  assert public.world_board_agents('share',10,agent,30000,'Orbit','Other','code')->'me'->>'method'='computer';
  foreach invalid in array array['<script>','user@host','123 456 789','www.test','a/b',repeat('x',41)] loop
    begin perform public.world_board_agents('share',10,agent,1000,'Bot',invalid,'code'); assert false;
      exception when check_violation then null; end;
  end loop;
  begin perform public.world_board_agents('share',10,agent,1000,'Bot','Other','human'); assert false;
    exception when check_violation then null; end;
  assert public.world_board_agents('list',10,agent)->'me'->>'best'='22000';
  robots := public.world_board_agents('share',100,agent,25000,'Orbit',null,'code');
  assert robots->'me'->>'method'='code' and not (robots->'me' ? 'model');

  -- The top 20 and the owner's exact rank both exclude other divisions.
  for i in 1..24 loop
    perform public.world_board_agents('share',100,'agent:'||lpad(i::text,64,'0'),i);
  end loop;
  robots := public.world_board_agents('list',100,agent);
  assert jsonb_array_length(robots->'players')=20 and robots->'me'->>'rank'='25';
  assert robots->'players'->19->>'best'='20';
  assert robots->'me'->>'method'='code';
  assert public.world_board_v2('list',100,human)->'me'->>'rank'='1';
  assert public.world_board('remove',human)->>'me' is null;
  assert public.world_board_agents('list',10,agent)->'me'->>'best'='22000';
  assert public.world_board_agents('remove',100,agent)->>'me' is null;
  assert public.world_board_v2('list',100,human)->'me'->>'best'='1010000';
  assert public.world_board_agents('list',5,agent)->'me'->>'best'='6000';
end $$;
reset role;
update private.agent_scores set shared_at=now()-interval '90 days' where board=5;
set local role anon;
do $$begin
  assert public.world_board_agents('list',5,'agent:'||repeat('a',64))='{"board":5,"me":null,"players":[]}'::jsonb;
  assert jsonb_array_length(public.world_board_agents('list',100)->'players')=20;
  assert public.world_board_v2('list',5,repeat('a',64))->'me'->>'best'='3000';
  perform public.world_board_agents('share',5,'agent:'||repeat('b',64),2000);
end $$;
reset role;
do $$begin
  assert (select count(*) from private.agent_scores where board=5)=1;
end $$;
rollback;
