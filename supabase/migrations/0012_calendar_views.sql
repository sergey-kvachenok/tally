-- 0012: workout totals, calendar, month line, program period card. Security invoker.

-- Totals of one workout: total and net time (pauses removed), sets, volume, skipped
-- exercises, not-done sets. Open workouts have null times.
create view public.v_workout_summary with (security_invoker = on) as
with pauses as (
  select workout_id, sum(extract(epoch from (ended_at - started_at)))::integer as paused_sec
  from public.workout_pauses
  where ended_at is not null
  group by workout_id
),
volume as (
  select workout_id, sum(volume_kg) as volume_kg, count(*)::integer as sets_done
  from (
    select v.workout_id, public.set_volume_kg(v.load_kg, v.reps, v.per_side) as volume_kg
    from public.v_work_sets v
  ) x
  group by workout_id
),
exercises as (
  select
    we.workout_id,
    count(*) filter (where we.status = 'skipped')::integer as exercises_skipped,
    count(*) filter (where we.status <> 'skipped')::integer as exercises_done
  from public.workout_exercises we
  group by we.workout_id
),
not_done as (
  select we.workout_id, count(*)::integer as sets_not_done
  from public.sets s
  join public.workout_exercises we on we.id = s.workout_exercise_id
  where s.status = 'not_done'
  group by we.workout_id
)
select
  w.user_id,
  w.id as workout_id,
  w.template_id,
  t.name as template_name,
  w.started_at,
  w.finished_at,
  w.finish_kind,
  extract(epoch from (w.finished_at - w.started_at))::integer as total_sec,
  (extract(epoch from (w.finished_at - w.started_at))::integer - coalesce(p.paused_sec, 0)) as net_sec,
  coalesce(p.paused_sec, 0) as paused_sec,
  coalesce(v.sets_done, 0) as sets_done,
  coalesce(v.volume_kg, 0) as volume_kg,
  coalesce(e.exercises_done, 0) as exercises_done,
  coalesce(e.exercises_skipped, 0) as exercises_skipped,
  coalesce(n.sets_not_done, 0) as sets_not_done
from public.workouts w
left join public.templates t on t.id = w.template_id
left join pauses p on p.workout_id = w.id
left join volume v on v.workout_id = w.id
left join exercises e on e.workout_id = w.id
left join not_done n on n.workout_id = w.id
where w.deleted_at is null;

-- Calendar: one row per finished workout with its day (UTC date of the start).
create view public.v_calendar_days with (security_invoker = on) as
select
  user_id,
  (started_at at time zone 'UTC')::date as day,
  workout_id,
  template_id,
  template_name,
  started_at,
  total_sec,
  net_sec,
  sets_done,
  volume_kg
from public.v_workout_summary
where finished_at is not null;

-- The line above the calendar: "November: 13 workouts · 9 h 40 min · 42 t".
create view public.v_month_totals with (security_invoker = on) as
select
  user_id,
  date_trunc('month', started_at at time zone 'UTC')::date as month,
  count(*)::integer as workouts,
  sum(total_sec)::integer as total_sec,
  sum(volume_kg) as volume_kg
from public.v_workout_summary
where finished_at is not null
group by user_id, date_trunc('month', started_at at time zone 'UTC');

-- Program card: "since 3 Oct · 9 weeks · 27 workouts · round 7".
create view public.v_program_period_stats with (security_invoker = on) as
select
  p.user_id,
  p.id as period_id,
  p.program_id,
  p.started_at,
  p.ended_at,
  floor(extract(epoch from (coalesce(p.ended_at, now()) - p.started_at)) / 604800)::integer as weeks,
  (
    select count(*)::integer
    from public.program_round_items i
    join public.program_rounds r on r.id = i.round_id
    where r.period_id = p.id and i.status = 'done'
  ) as workouts,
  (select max(r.round_no) from public.program_rounds r where r.period_id = p.id) as current_round
from public.program_periods p;

grant select on public.v_workout_summary, public.v_calendar_days, public.v_month_totals,
  public.v_program_period_stats to authenticated;
