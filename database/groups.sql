-- One-time installation on an empty Multiply project. Expose only the public
-- API schema. No application key has direct access to player or usage rows.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to anon, authenticated;

create table private.rooms (
  room bytea primary key,
  expires timestamptz not null default (now() + interval '30 days'),
  next_number integer not null default 2
);
create index rooms_expiration on private.rooms(expires);
create table private.players (
  room bytea references private.rooms on delete cascade,
  member bytea not null,
  number integer not null,
  best integer,
  plays integer not null default 0,
  primary key (room,member),
  unique (room,number)
);
create table private.daily_usage (
  day date not null,
  event text not null check (event in ('start','finish','study')),
  hits bigint not null default 1,
  primary key (day,event)
);
alter table private.rooms enable row level security;
alter table private.players enable row level security;
alter table private.daily_usage enable row level security;
revoke all on private.rooms, private.players, private.daily_usage from public, anon, authenticated;

-- The invitation alone can enroll a new numbered participant. It cannot
-- identify another player, submit their time or remove them. Store only
-- per-room digests of secrets and never return them to the leaderboard.
create function private.play_group(action text, invite text, device text, score integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r bytea;
  m bytea;
  n integer;
  uid uuid := auth.uid();
  expiry timestamptz;
begin
  if invite is null or invite !~ '^[0-9a-f]{64}$'
     or device is null or device !~ '^[0-9a-f]{64}$' or device = invite
     or action is null or action not in ('create','list','join','score','leave','delete') then
    raise exception 'invalid request';
  end if;
  r := sha256(convert_to(invite,'UTF8'));
  m := sha256(convert_to(invite || case when uid is null then 'guest:' || device else 'account:' || uid::text end,'UTF8'));

  if action = 'create' then
    delete from private.rooms where expires <= now();
    if (select count(*) from private.rooms) >= 5000 then raise exception 'capacity reached'; end if;
    insert into private.rooms(room) values (r) on conflict do nothing;
    if not found then raise exception 'unavailable'; end if;
    insert into private.players(room,member,number) values (r,m,1);
  end if;

  select expires into expiry from private.rooms where room=r and expires>now() for update;
  if not found then raise exception 'unavailable'; end if;
  select number into n from private.players where room=r and member=m;
  if action='join' and n is null then
    if (select count(*) from private.players where room=r)>=64 then raise exception 'unavailable'; end if;
    update private.rooms set next_number=next_number+1 where room=r returning next_number-1 into n;
    insert into private.players(room,member,number) values (r,m,n);
  end if;
  if n is null then raise exception 'unavailable'; end if;
  if action='delete' then
    if n<>1 then raise exception 'unavailable'; end if;
    delete from private.rooms where room=r;
    return '{}'::jsonb;
  elsif action='leave' then
    if n=1 then raise exception 'owner must delete group'; end if;
    delete from private.players where room=r and member=m;
    return '{}'::jsonb;
  elsif action='score' then
    if score is null or score not between 1 and 999999999 then raise exception 'invalid score'; end if;
    update private.players set best=least(score,best), plays=plays+1 where room=r and member=m;
  end if;
  return jsonb_build_object('me',n,'owner',n=1,'expires',expiry,'players',(
    select jsonb_agg(jsonb_build_object('number',number,'best',best,'count',plays)
                     order by best nulls last, number) from private.players where room=r
  ));
end
$$;

-- Counts are independent of sign-in, rooms and scores. No visitor identifier.
create function private.count_practice(event text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into private.daily_usage(day,event) values ((now() at time zone 'UTC')::date,$1)
    on conflict on constraint daily_usage_pkey do update set hits=private.daily_usage.hits+1;
end
$$;
create function public.play_group(action text, invite text, device text, score integer default null)
returns jsonb language sql security invoker set search_path = ''
as $$ select private.play_group($1,$2,$3,$4) $$;
create function public.count_practice(event text)
returns void language sql security invoker set search_path = ''
as $$ select private.count_practice($1) $$;
revoke execute on function private.play_group(text,text,text,integer), private.count_practice(text),
  public.play_group(text,text,text,integer), public.count_practice(text) from public, anon, authenticated;
grant execute on function private.play_group(text,text,text,integer), private.count_practice(text),
  public.play_group(text,text,text,integer), public.count_practice(text) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
