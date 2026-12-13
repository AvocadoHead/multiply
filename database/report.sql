-- Opt-in daily event totals (UTC), including today
select d.day, coalesce(sum(hits) filter(where event='start'),0) as starts,
  coalesce(sum(hits) filter(where event='finish'),0) as finishes,
  coalesce(sum(hits) filter(where event='study'),0) as study_sessions
from (select (now() at time zone 'UTC')::date - n as day from generate_series(0,29) n) d
left join private.daily_usage u on u.day=d.day
group by d.day order by d.day desc;
