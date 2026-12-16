-- Optional public attribution for the best time. Keep the original private
-- ranking implementation for validation, identity, ordering and expiry.
begin;
alter table private.agent_scores
  add column model text check (model collate pg_catalog."und-x-icu" ~ '^[[:alnum:]][[:alnum:] ._+-]{0,39}$'
    and model !~ '([0-9][ ._-]*){7}' and model !~* 'www[.]'),
  add column method text check (method in ('code','computer'));

create function private.agent_ranking(action text, board integer, device text, score integer,
  nickname text, model text, method text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  leaders jsonb;
  mine integer;
begin
  if auth.uid() is not null then raise exception 'invalid request'; end if;
  result := private.world_board_agents($1,$2,$3,$4,$5);
  mine := (result->'me'->>'number')::integer;
  if $1='share' then
    -- A slower submission cannot change how a faster time was achieved.
    update private.agent_scores w set model=nullif(btrim($6),''), method=$7
      where w.number=mine and w.best=$4;
  end if;
  select coalesce(jsonb_agg(p.item || jsonb_strip_nulls(jsonb_build_object(
    'model',w.model,'method',w.method)) order by p.pos),'[]'::jsonb)
    into leaders
    from jsonb_array_elements(result->'players') with ordinality p(item,pos)
    join private.agent_scores w on w.number=(p.item->>'number')::integer;
  if mine is not null then
    result := jsonb_set(result,'{me}',result->'me' || coalesce((
      select jsonb_strip_nulls(jsonb_build_object('model',w.model,'method',w.method))
      from private.agent_scores w where w.number=mine),'{}'::jsonb));
  end if;
  return jsonb_set(result,'{players}',leaders);
end $$;

-- Replace the stateless wrapper atomically, retaining all five original
-- arguments and defaults. Older clients continue to list, publish and remove.
drop function public.world_board_agents(text,integer,text,integer,text);
create function public.world_board_agents(action text, board integer, device text default null,
  score integer default null, nickname text default null, model text default null, method text default null)
returns jsonb language sql security invoker set search_path=''
as $$ select private.agent_ranking($1,$2,$3,$4,$5,$6,$7) $$;
revoke execute on function private.world_board_agents(text,integer,text,integer,text),
  public.world_board_agents(text,integer,text,integer,text,text,text),
  private.agent_ranking(text,integer,text,integer,text,text,text) from public, anon, authenticated;
grant execute on function public.world_board_agents(text,integer,text,integer,text,text,text),
  private.agent_ranking(text,integer,text,integer,text,text,text) to anon;
notify pgrst, 'reload schema';
commit;
