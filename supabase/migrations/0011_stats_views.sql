-- 0011: statistics formulas and the per-session views. Formulas equal packages/shared/src/stats
-- (Epley: weight * (1 + reps / 30), reps <= 12; volume = weight * reps, doubled per side);
-- a test in supabase/tests proves equality. Warm-up sets never count. Views are security
-- invoker, so RLS of the base tables applies.

create or replace function public.e1rm_kg(weight_kg numeric, reps integer)
returns numeric
language sql
immutable
as $$
  select case
    when weight_kg is null or reps is null then null
    when weight_kg <= 0 or reps <= 0 or reps > 12 then null
    when reps = 1 then weight_kg
    else weight_kg * (1 + reps / 30.0)
  end;
$$;

create or replace function public.set_volume_kg(load_kg numeric, reps integer, per_side boolean)
returns numeric
language sql
immutable
as $$
  select case
    when load_kg is null or reps is null then null
    else load_kg * reps * (case when per_side then 2 else 1 end)
  end;
$$;

-- Done work sets with the load that statistics use: for a bodyweight exercise the add-on
-- plus the body weight logged within 14 days of the workout, otherwise null (not counted).
create view public.v_work_sets with (security_invoker = on) as
select
  s.user_id,
  w.id as workout_id,
  we.id as workout_exercise_id,
  we.exercise_id,
  w.template_id,
  w.started_at,
  s.set_no,
  s.weight_kg,
  s.reps,
  s.seconds,
  ue.type,
  ue.per_side,
  case ue.type
    when 'bodyweight' then bw.weight_kg + coalesce(s.weight_kg, 0)
    else s.weight_kg
  end as load_kg
from public.sets s
join public.workout_exercises we on we.id = s.workout_exercise_id
join public.workouts w on w.id = we.workout_id
join public.user_exercises ue on ue.id = we.exercise_id
left join lateral (
  select b.weight_kg
  from public.body_weight_entries b
  where ue.type = 'bodyweight'
    and b.user_id = w.user_id
    and b.measured_at between w.started_at - interval '14 days' and w.started_at + interval '14 days'
  order by abs(extract(epoch from (b.measured_at - w.started_at)))
  limit 1
) bw on true
where s.set_type = 'work' and s.status = 'done' and w.deleted_at is null;

-- One row per (workout, exercise): graphs and sparklines.
create view public.v_exercise_session_stats with (security_invoker = on) as
with sets_with_stats as (
  select
    v.*,
    public.e1rm_kg(v.load_kg, v.reps) as e1rm_kg,
    public.set_volume_kg(v.load_kg, v.reps, v.per_side) as volume_kg
  from public.v_work_sets v
),
best as (
  select distinct on (workout_id, exercise_id)
    workout_id, exercise_id, weight_kg as best_weight_kg, reps as best_reps
  from sets_with_stats
  order by workout_id, exercise_id, weight_kg desc nulls last, reps desc nulls last
)
select
  s.user_id,
  s.workout_id,
  s.exercise_id,
  s.template_id,
  s.started_at,
  s.type,
  b.best_weight_kg,
  b.best_reps,
  max(s.e1rm_kg) as best_e1rm_kg,
  sum(s.volume_kg) as volume_kg,
  max(s.seconds) as best_seconds,
  count(*)::integer as sets_done,
  p.id as period_id
from sets_with_stats s
join best b on b.workout_id = s.workout_id and b.exercise_id = s.exercise_id
left join public.program_periods p
  on p.user_id = s.user_id
 and s.started_at >= p.started_at
 and (p.ended_at is null or s.started_at < p.ended_at)
group by s.user_id, s.workout_id, s.exercise_id, s.template_id, s.started_at, s.type,
         b.best_weight_kg, b.best_reps, p.id;

-- One row per exercise with history: last activity and the 8-week change of the headline
-- number (e1RM for weight × reps, reps for bodyweight, seconds for time).
create view public.v_exercise_summary with (security_invoker = on) as
with sessions as (
  select
    user_id, exercise_id, started_at,
    case type
      when 'weight_reps' then best_e1rm_kg
      when 'bodyweight' then best_reps::numeric
      else best_seconds::numeric
    end as headline
  from public.v_exercise_session_stats
),
latest as (
  select distinct on (user_id, exercise_id) user_id, exercise_id, started_at, headline
  from sessions order by user_id, exercise_id, started_at desc
),
baseline as (
  select distinct on (user_id, exercise_id) user_id, exercise_id, headline
  from sessions
  where started_at >= now() - interval '8 weeks'
  order by user_id, exercise_id, started_at asc
)
select
  l.user_id,
  l.exercise_id,
  l.started_at as last_workout_at,
  (select count(*)::integer from sessions s where s.user_id = l.user_id and s.exercise_id = l.exercise_id) as sessions,
  l.headline as latest_value,
  l.headline - b.headline as delta_8w
from latest l
left join baseline b on b.user_id = l.user_id and b.exercise_id = l.exercise_id;

grant select on public.v_work_sets, public.v_exercise_session_stats, public.v_exercise_summary
  to authenticated;
