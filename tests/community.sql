-- Run on disposable databases after groups.sql and community.sql.
begin;
set local role anon;
do $$
declare
  id text := repeat('a',64);
  other text := repeat('b',64);
  board jsonb;
  x text;
begin
  assert not has_table_privilege('anon','private.world_scores','SELECT');
  assert not has_table_privilege('authenticated','private.feedback','SELECT');
  assert not has_table_privilege('anon','private.feedback','INSERT');
  assert not has_function_privilege('authenticated','public.send_feedback(text,text)','execute');
  assert public.world_board('list')='{"me":null,"players":[]}'::jsonb;
  board:=public.world_board('share',id,45000,'כוכב','IL');
  assert board->'me' = board->'players'->0;
  assert board->'me'->>'nickname'='כוכב';
  assert position(id in board::text)=0 and position('hash' in board::text)=0;
  board:=public.world_board('share',other,45000);
  assert board->'me'->>'rank'='1' and board->'me'->>'nickname' is null;
  assert public.world_board('list')->>'me' is null;
  board:=public.world_board('share',id,90000,'Skye','AU');
  assert board->'me'->>'best'='45000' and board->'me'->>'country'='AU';
  board:=public.world_board('share',id,43000);
  assert board->'me'->>'nickname' is null and board->'me'->>'best'='43000';
  assert public.world_board('list',other)->'me'->>'rank'='2';
  assert jsonb_array_length(public.world_board('remove',other)->'players')=1;
  for i in 1..24 loop
    perform public.world_board('share',lpad(i::text,64,'0'),41000+i);
  end loop;
  board:=public.world_board('list',id);
  assert jsonb_array_length(board->'players')=20 and board->'me'->>'rank'='25';
  assert board->'players'->19->>'best'='41020';
  foreach x in array array['<b>','email@','a b','Multiplyer5',repeat('x',19),'1234567'] loop
    begin
      perform public.world_board('share',id,43000,x);
      assert false;
    exception when raise_exception then null; end;
  end loop;
  begin perform public.world_board('share',id,43000,null,'ZZ'); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board('share',id,10999); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board('remove'); assert false;
    exception when raise_exception then null; end;
  begin perform public.world_board('remove','wrong'); assert false;
    exception when raise_exception then null; end;
  foreach x in array array[' ',E'\n','a@b','https://test','123-456-789',repeat('x',501)] loop
    begin
      perform public.send_feedback('bug',x);
      assert false;
    exception when raise_exception then null; end;
  end loop;
  perform public.send_feedback('bug',' test ');
  perform public.send_feedback('bug','test');
  perform public.send_feedback('idea','רעיון');
end $$;
reset role;
update private.world_scores set shared_at=now()-interval '91 days';
do $$begin
  assert (select count(*) from private.feedback)=2;
  assert public.world_board('list',repeat('a',64))='{"me":null,"players":[]}'::jsonb;
end $$;
rollback;
