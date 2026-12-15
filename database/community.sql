-- Multiply, after groups.sql. Only the anonymous, opt-in RPCs below are exposed.
begin;
create table private.world_scores (
  owner_hash bytea primary key,
  number integer generated always as identity unique,
  best integer not null check (best between 11000 and 999999999),
  nickname text,
  country text,
  shared_at timestamptz not null default now()
);
create index world_speed on private.world_scores(best,number);
create index world_expiry on private.world_scores(shared_at);
create table private.feedback (
  received timestamptz not null default now(),
  category text not null check (category in ('bug','idea')),
  message text not null check (length(message) between 1 and 500)
);
create index feedback_date on private.feedback(received);
alter table private.world_scores enable row level security;
alter table private.feedback enable row level security;
revoke all on private.world_scores, private.feedback from public, anon, authenticated;

-- No group token, account, IP address or locale enters either table.
create function private.world_board(action text, device text, score integer, nickname text, country text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  key_hash bytea;
  cutoff timestamptz := now() - interval '90 days';
  mine integer;
begin
  if auth.uid() is not null or action is null or action not in ('list','share','remove')
     or (device is null and action<>'list')
     or (device is not null and device !~ '^[0-9a-f]{64}$') then
    raise exception 'invalid request';
  end if;
  key_hash := sha256(convert_to('world:' || device,'UTF8'));
  if action='remove' then
    delete from private.world_scores where owner_hash=key_hash;
  elsif action='share' then
    if score is null or score not between 11000 and 999999999
       or (nickname is not null and (
          nickname collate pg_catalog."und-x-icu" !~ '^[[:alnum:]_-]{1,18}$'
          or nickname ~* '^(multiplyer|multiplier)[0-9]+$' or nickname ~ '[0-9]{5}'))
       or (country is not null and country <> all(string_to_array('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW',' '))) then
      raise exception 'invalid entry';
    end if;
    perform pg_advisory_xact_lock(107550);
    delete from private.world_scores where shared_at<=cutoff;
    update private.world_scores w set best=least(w.best,score),
      nickname=$4, country=$5, shared_at=now() where owner_hash=key_hash;
    if not found then
      if (select count(*) from private.world_scores)>=50000
        or (select count(*) from private.world_scores where shared_at>now()-interval '1 minute')>=120 then
        raise exception 'busy';
      end if;
      insert into private.world_scores(owner_hash,best,nickname,country) values(key_hash,score,$4,$5);
    end if;
  end if;
  select number into mine from private.world_scores where owner_hash=key_hash and shared_at>cutoff;
  return (
    with leaders as (
      select number,best,w.nickname,w.country,rank() over(order by best) as rank
      from private.world_scores w where shared_at>cutoff order by best,number limit 20
    )
    select jsonb_build_object(
      'players',coalesce((select jsonb_agg(l order by best,number) from leaders l),'[]'::jsonb),
      'me',(select jsonb_build_object('number',w.number,'best',w.best,'nickname',w.nickname,'country',w.country,
        'rank',1+(select count(*) from private.world_scores s where s.best<w.best and s.shared_at>cutoff))
        from private.world_scores w where w.number=mine)
    )
  );
end $$;

create function private.send_feedback(category text, message text)
returns void language plpgsql security definer set search_path='' as $$
declare
  body text := btrim(message,E' \t\n\r');
begin
  if auth.uid() is not null or category is null or category not in ('idea','bug')
     or body is null or length(body) not between 1 and 500
     or body ~* '(@|https?://|www\.|[0-9]([ .()-]*[0-9]){6})' then
    raise exception 'invalid message';
  end if;
  perform pg_advisory_xact_lock(107551);
  delete from private.feedback where received<=now()-interval '90 days';
  if (select count(*) from private.feedback where received>now()-interval '1 minute')>=30
      or (select count(*) from private.feedback)>=10000 then
    raise exception 'busy';
  end if;
  if not exists(select from private.feedback f where f.received>now()-interval '10 minutes'
      and f.message=body and f.category=$1) then
    insert into private.feedback(category,message) values($1,body);
  end if;
end $$;

create function public.world_board(action text, device text default null, score integer default null,
  nickname text default null, country text default null)
returns jsonb language sql security invoker set search_path=''
as $$ select private.world_board($1,$2,$3,$4,$5) $$;
create function public.send_feedback(category text, message text)
returns void language sql security invoker set search_path=''
as $$ select private.send_feedback($1,$2) $$;
revoke execute on function public.world_board(text,text,integer,text,text),private.world_board(text,text,integer,text,text),
  public.send_feedback(text,text),private.send_feedback(text,text) from public, anon, authenticated;
grant execute on function public.world_board(text,text,integer,text,text),private.world_board(text,text,integer,text,text),
  public.send_feedback(text,text),private.send_feedback(text,text) to anon;
notify pgrst, 'reload schema';
commit;
