-- 0017: apply_<kind> for sets (contract in 0016). rest_overrun_sec is a generated column, so
-- the restOverrunSec the shared appliers patch is never written here.

-- What a logged set records (shared setLogValuesShape); EditSet edits these minus rpe.
create or replace function public.cmd_set_value_keys()
returns text[]
language sql
immutable
as $$
  select '{weightKg,reps,seconds,distanceM,rpe,inputUnit,inputValue,plannedRestSec,actualRestSec}'::text[];
$$;

-- Writes the fields present in v (camelCase) to one set; absent fields keep their value.
create or replace function public.cmd_patch_set(p_set_id uuid, v jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.sets;
begin
  perform public.cmd_check_set_scales(v);
  r := jsonb_populate_record(null::public.sets, public.cmd_snake_keys(v));
  update public.sets set
    status = case when v ? 'status' then r.status else status end,
    started_at = case when v ? 'startedAt' then r.started_at else started_at end,
    done_at = case when v ? 'doneAt' then r.done_at else done_at end,
    weight_kg = case when v ? 'weightKg' then r.weight_kg else weight_kg end,
    reps = case when v ? 'reps' then r.reps else reps end,
    seconds = case when v ? 'seconds' then r.seconds else seconds end,
    distance_m = case when v ? 'distanceM' then r.distance_m else distance_m end,
    rpe = case when v ? 'rpe' then r.rpe else rpe end,
    input_unit = case when v ? 'inputUnit' then r.input_unit else input_unit end,
    input_value = case when v ? 'inputValue' then r.input_value else input_value end,
    planned_rest_sec = case when v ? 'plannedRestSec' then r.planned_rest_sec else planned_rest_sec end,
    actual_rest_sec = case when v ? 'actualRestSec' then r.actual_rest_sec else actual_rest_sec end,
    client_ts = greatest(client_ts, p_client_ts)
  where id = p_set_id;
end;
$$;

-- Inserts a set row from a camelCase snapshot; owner and LWW clock are the command's.
create or replace function public.cmd_insert_set(
  p_user_id uuid, v jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.sets;
begin
  perform public.cmd_check_set_scales(v);
  r := jsonb_populate_record(null::public.sets, public.cmd_snake_keys(v));
  insert into public.sets (id, user_id, workout_exercise_id, set_no, round_no, set_type,
    type_source, status, weight_kg, reps, seconds, distance_m, rpe, input_unit, input_value,
    planned_weight_kg, planned_reps, planned_seconds, started_at, done_at, planned_rest_sec,
    actual_rest_sec, client_ts)
  values (r.id, p_user_id, r.workout_exercise_id, r.set_no, r.round_no, r.set_type,
    r.type_source, r.status, r.weight_kg, r.reps, r.seconds, r.distance_m, r.rpe, r.input_unit,
    r.input_value, r.planned_weight_kg, r.planned_reps, r.planned_seconds, r.started_at,
    r.done_at, r.planned_rest_sec, r.actual_rest_sec, p_client_ts);
end;
$$;

-- "✓": a pending or not-done set of a running workout becomes done; started_at stays.
create or replace function public.apply_log_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.sets;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload,
      '{setId,workoutExerciseId,doneAt}' || public.cmd_set_value_keys()) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  select * into s from public.sets where id = (p_payload ->> 'setId')::uuid;
  if s.status = 'done' then
    return 'set_already_done';
  end if;
  v_refusal := public.cmd_set_workout_refusal(p_user_id, s.id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if s.started_at > (p_payload ->> 'doneAt')::timestamptz then
    return 'set_start_after_done';
  end if;
  perform public.cmd_patch_set(s.id, p_payload || '{"status": "done"}', p_client_ts);
  return null;
end;
$$;

-- Undo of "✓": the set returns to the carried state (pending / not_done, values, done_at).
create or replace function public.apply_unlog_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_restore jsonb := p_payload -> 'restore';
  v_refusal text;
begin
  if not (public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,restore}')
      and public.cmd_keys_valid(v_restore, '{status,doneAt}' || public.cmd_set_value_keys())
      and v_restore ->> 'status' in ('pending', 'not_done')) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if not exists (select 1 from public.sets where id = (p_payload ->> 'setId')::uuid
                 and status = 'done' and done_at is not null) then
    return 'set_not_done';
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid, v_restore, p_client_ts);
  return null;
end;
$$;

-- Fix a set (live or in history): only the given fields change.
create or replace function public.apply_edit_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId}',
      array_remove(public.cmd_set_value_keys(), 'rpe'), 1) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid, p_payload, p_client_ts);
  return null;
end;
$$;

-- "Start set": writes started_at (null clears it, as the inverse does).
create or replace function public.apply_start_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.sets;
  v_started_at timestamptz;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,startedAt}') then
    return 'invalid_payload';
  end if;
  v_started_at := (p_payload ->> 'startedAt')::timestamptz;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is null and v_started_at is not null then
    select * into s from public.sets where id = (p_payload ->> 'setId')::uuid;
    v_refusal := coalesce(public.cmd_set_workout_refusal(p_user_id, s.id),
      case when v_started_at > s.done_at then 'set_start_after_done' end);
  end if;
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid, p_payload, p_client_ts);
  return null;
end;
$$;
