-- Additive to groups.sql + community.sql. Existing classic records and RPC stay intact.
begin;
create table private.world_scores_v2 (
  board integer not null check (board in (5,100)),
  owner_hash bytea not null,
  number integer generated always as identity unique,
  best integer not null check (best between case board when 5 then 3000 when 100 then 1010000 end and 999999999),
  nickname text,
  shared_at timestamptz not null default now(),
  primary key (board,owner_hash)
);
create index world_v2_speed on private.world_scores_v2(board,best,number);
create index world_v2_expiry on private.world_scores_v2(board,shared_at);
alter table private.world_scores_v2 enable row level security;
revoke all on private.world_scores_v2 from public, anon, authenticated;

-- The versioned route serves only the additional boards. Public rows contain no
-- geography, account or browser key. Times are opt-in self-reports, not proof of play.
create function private.world_board_v2(action text, board integer, device text, score integer, nickname text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  key_hash bytea;
  cutoff timestamptz := now() - interval '90 days';
  mine integer;
  minimum_ms integer;
begin
  if auth.uid() is not null or $1 is null or $1 not in ('list','share','remove')
     or $2 is null or $2 not in (5,100)
     or ($3 is null and $1<>'list')
     or ($3 is not null and $3 !~ '^[0-9a-f]{64}$') then
    raise exception 'invalid request';
  end if;
  key_hash := sha256(convert_to('world:v2:' || $2::text || ':' || $3,'UTF8'));
  if $1='remove' then
    delete from private.world_scores_v2 w where w.board=$2 and w.owner_hash=key_hash;
  elsif $1='share' then
    -- Same conservative floor (200 ms per unique pair) as the classic RPC.
    minimum_ms := case $2 when 5 then 3000 when 100 then 1010000 end;
    if $4 is null or $4 not between minimum_ms and 999999999
       or ($5 is not null and (
          $5 collate pg_catalog."und-x-icu" !~ '^[[:alnum:]_-]{1,18}$'
          or $5 ~* '^(multiplyer|multiplier)[0-9]+$' or $5 ~ '[0-9]{5}')) then
      raise exception 'invalid entry';
    end if;
    perform pg_advisory_xact_lock(107552,$2);
    delete from private.world_scores_v2 w where w.board=$2 and w.shared_at<=cutoff;
    update private.world_scores_v2 w set best=least(w.best,$4), nickname=$5, shared_at=now()
      where w.board=$2 and w.owner_hash=key_hash;
    if not found then
      if (select count(*) from private.world_scores_v2 w where w.board=$2)>=50000
        or (select count(*) from private.world_scores_v2 w where w.board=$2 and w.shared_at>now()-interval '1 minute')>=120 then
        raise exception 'busy';
      end if;
      insert into private.world_scores_v2(board,owner_hash,best,nickname) values($2,key_hash,$4,$5);
    end if;
  end if;

  select w.number into mine from private.world_scores_v2 w
    where w.board=$2 and w.owner_hash=key_hash and w.shared_at>cutoff;
  return (
    with top20 as (
      select w.number,w.best,w.nickname,null::text as country
      from private.world_scores_v2 w where w.board=$2 and w.shared_at>cutoff
      order by w.best,w.number limit 20
    ), leaders as (
      select t.*,rank() over(order by t.best) as rank from top20 t
    )
    select jsonb_build_object(
      'board',$2,
      'players',coalesce((select jsonb_agg(l order by l.best,l.number) from leaders l),'[]'::jsonb),
      'me',(select jsonb_build_object('number',w.number,'best',w.best,'nickname',w.nickname,'country',null,
        'rank',1+(select count(*) from private.world_scores_v2 s where s.board=$2 and s.best<w.best and s.shared_at>cutoff))
        from private.world_scores_v2 w where w.number=mine)
    )
  );
end $$;

create function public.world_board_v2(action text, board integer, device text default null,
  score integer default null, nickname text default null)
returns jsonb language sql security invoker set search_path=''
as $$ select private.world_board_v2($1,$2,$3,$4,$5) $$;

revoke execute on function public.world_board_v2(text,integer,text,integer,text),
  private.world_board_v2(text,integer,text,integer,text) from public, anon, authenticated;
grant execute on function public.world_board_v2(text,integer,text,integer,text),
  private.world_board_v2(text,integer,text,integer,text) to anon;
notify pgrst, 'reload schema';
commit;
