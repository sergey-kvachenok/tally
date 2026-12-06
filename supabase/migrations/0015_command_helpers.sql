-- 0015: helpers of the per-kind apply_<kind> functions (0016-0018). They read payloads in the
-- camelCase of packages/shared/src/commands/payloads and repeat only the checks that protect
-- data; business rules live in the shared appliers. Every lookup filters by the caller's
-- user id: the apply functions are security definer and see every row.

-- camelCase payload keys -> snake_case columns, so jsonb_populate_record casts every field
-- to its column type exactly as the table declares it.
create or replace function public.cmd_snake_keys(p jsonb)
returns jsonb
language sql
immutable
as $$
  select coalesce(jsonb_object_agg(lower(regexp_replace(key, '([A-Z])', '_\1', 'g')), value), '{}')
  from jsonb_each(p);
$$;

-- Shared payloads are strict objects: every required key present (null allowed where the
-- schema is nullable), no unknown key, and a patch names at least min_optional fields.
create or replace function public.cmd_keys_valid(
  p jsonb, required text[], optional text[] default '{}', min_optional integer default 0)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p) = 'object'
    and p ?& required
    and not exists (select 1 from jsonb_object_keys(p) k where k <> all (required || optional))
    and (select count(*) from jsonb_object_keys(p) k where k = any (optional)) >= min_optional;
$$;

-- Validation refuses, never clamps: a numeric column would round a value with more decimals
-- than it stores, so such a value raises check_violation (mapped to invalid_payload).
create or replace function public.cmd_check_scale(p jsonb, keys text[], scale integer)
returns void
language plpgsql
immutable
as $$
declare
  k text;
  v numeric;
begin
  foreach k in array keys loop
    v := (p ->> k)::numeric;
    if v is not null and v <> round(v, scale) then
      raise exception using errcode = 'check_violation', message = k || ': too many decimals';
    end if;
  end loop;
end;
$$;

-- Decimal places of the set columns (numeric(7,2) kilograms, numeric(8,1) metres, RPE).
create or replace function public.cmd_check_set_scales(p jsonb)
returns void
language sql
immutable
as $$
  select public.cmd_check_scale(p, '{weightKg,inputValue,plannedWeightKg}', 2);
  select public.cmd_check_scale(p, '{distanceM,rpe}', 1);
$$;

-- findWorkout + "still running" of the shared lookups: null when the workout is open.
create or replace function public.cmd_open_workout_refusal(p_user_id uuid, p_workout_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when w.id is null then 'workout_not_found'
    when w.finished_at is not null then 'workout_finished'
  end
  from (select 1) one
  left join public.workouts w
    on w.id = p_workout_id and w.user_id = p_user_id and w.deleted_at is null;
$$;

-- findSet: the set exists for this user and sits on the card the command names.
create or replace function public.cmd_set_refusal(p_user_id uuid, p jsonb)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when s.id is null then 'set_not_found'
    when s.workout_exercise_id <> (p ->> 'workoutExerciseId')::uuid then 'set_exercise_mismatch'
  end
  from (select 1) one
  left join public.sets s on s.id = (p ->> 'setId')::uuid and s.user_id = p_user_id;
$$;

-- checkSetWorkoutOpen: the set's card and its workout exist, the workout is not finished.
create or replace function public.cmd_set_workout_refusal(p_user_id uuid, p_set_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.id is null then 'workout_exercise_not_found'
    else public.cmd_open_workout_refusal(p_user_id, c.workout_id)
  end
  from public.sets s
  left join public.workout_exercises c on c.id = s.workout_exercise_id and c.user_id = p_user_id
  where s.id = p_set_id;
$$;

-- checkNewSet: the card is the caller's, the id is free (in any account), the number is free.
create or replace function public.cmd_new_set_refusal(
  p_user_id uuid, p_set_id uuid, p_card_id uuid, p_set_no integer)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not exists (
      select 1 from public.workout_exercises c where c.id = p_card_id and c.user_id = p_user_id)
      then 'workout_exercise_not_found'
    when exists (select 1 from public.sets s where s.id = p_set_id) then 'set_exists'
    when exists (
      select 1 from public.sets s where s.workout_exercise_id = p_card_id and s.set_no = p_set_no)
      then 'set_no_taken'
  end;
$$;

-- A reference a payload carries points at the caller's own row (or is null). The apply
-- functions bypass RLS, so a foreign key alone would accept another account's id.
create or replace function public.cmd_is_owned(p_table regclass, p_id uuid, p_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  owned boolean;
begin
  if p_id is null then
    return true;
  end if;
  execute format('select exists (select 1 from %s where id = $1 and user_id = $2)', p_table)
    into owned using p_id, p_user_id;
  return owned;
end;
$$;

-- getActiveWorkout: not finished, not in the trash; at most one per user (workouts_active_idx).
create or replace function public.cmd_has_active_workout(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.workouts w
                 where w.user_id = p_user_id and w.finished_at is null and w.deleted_at is null);
$$;
