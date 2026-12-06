-- 0016: apply_<kind> for the workout lifecycle. Each mirrors
-- packages/shared/src/commands/apply/apply-<kind>.ts: same refusal codes, same rows. Contract:
-- (user, device, clientTs, payload) -> null when applied, else the refusal code. A check or
-- cast error propagates; apply_commands maps it to invalid_payload (0020). Updates write only
-- their own fields and move client_ts forward only (LWW, decisions/data-model.md).

create or replace function public.apply_start_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.workouts;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId,templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}') then
    return 'invalid_payload';
  end if;
  r := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(p_payload));
  r.id := (p_payload ->> 'workoutId')::uuid;
  if exists (select 1 from public.workouts w where w.id = r.id) then
    return 'workout_exists';
  end if;
  if public.cmd_has_active_workout(p_user_id) then
    return 'active_workout_exists';
  end if;
  if not (public.cmd_is_owned('public.templates', r.template_id, p_user_id)
      and public.cmd_is_owned('public.template_versions', r.template_version_id, p_user_id)
      and public.cmd_is_owned('public.program_round_items', r.program_round_item_id, p_user_id)) then
    return 'invalid_payload';
  end if;
  if not public.cmd_is_owned('public.devices', p_device_id, p_user_id) then
    return 'device_not_registered';
  end if;
  insert into public.workouts (id, user_id, template_id, template_version_id,
    program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id, client_ts)
  values (r.id, p_user_id, r.template_id, r.template_version_id, r.program_round_item_id,
    r.started_at, r.default_rest_sec, r.display_unit, p_device_id, p_client_ts);
  return null;
end;
$$;

-- "Start new": a running workout without done sets goes away with its cards and sets.
-- Children are deleted explicitly, as the shared applier lists them.
create or replace function public.apply_discard_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId}') then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutId')::uuid;
  v_refusal := public.cmd_open_workout_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if exists (select 1 from public.sets s
             join public.workout_exercises c on c.id = s.workout_exercise_id
             where c.workout_id = v_id and s.status = 'done') then
    return 'workout_has_done_sets';
  end if;
  delete from public.sets s using public.workout_exercises c
    where c.id = s.workout_exercise_id and c.workout_id = v_id;
  delete from public.workout_exercises c where c.workout_id = v_id;
  delete from public.workouts w where w.id = v_id;
  return null;
end;
$$;

-- "Continue here": the running workout moves to another device of the same account.
create or replace function public.apply_claim_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_device uuid;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId,activeDeviceId}') then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutId')::uuid;
  v_device := (p_payload ->> 'activeDeviceId')::uuid;
  v_refusal := public.cmd_open_workout_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if not public.cmd_is_owned('public.devices', v_device, p_user_id) then
    return 'device_not_registered';
  end if;
  update public.workouts
    set active_device_id = v_device, client_ts = greatest(client_ts, p_client_ts)
    where id = v_id;
  return null;
end;
$$;

create or replace function public.apply_finish_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_finished_at timestamptz;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId,finishedAt,finishKind}') then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutId')::uuid;
  v_finished_at := (p_payload ->> 'finishedAt')::timestamptz;
  v_refusal := public.cmd_open_workout_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if exists (select 1 from public.workouts w where w.id = v_id and w.started_at > v_finished_at) then
    return 'finish_before_start';
  end if;
  update public.workouts
    set finished_at = v_finished_at, finish_kind = p_payload ->> 'finishKind',
        client_ts = greatest(client_ts, p_client_ts)
    where id = v_id;
  return null;
end;
$$;

-- History -> reopen: a finished workout runs again unless another one is running.
create or replace function public.apply_reopen_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.workouts;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId}') then
    return 'invalid_payload';
  end if;
  select * into w from public.workouts
    where id = (p_payload ->> 'workoutId')::uuid and user_id = p_user_id and deleted_at is null;
  if not found then
    return 'workout_not_found';
  end if;
  if w.finished_at is null then
    return 'workout_not_finished';
  end if;
  if public.cmd_has_active_workout(p_user_id) then
    return 'active_workout_exists';
  end if;
  update public.workouts
    set finished_at = null, finish_kind = null, client_ts = greatest(client_ts, p_client_ts)
    where id = w.id;
  return null;
end;
$$;
