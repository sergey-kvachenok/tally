-- 0034: forward-only over 0031. A LogSet whose workout another device discarded brings the
-- workout back from `restore.workout`, finished automatically (finished_at = doneAt, held by
-- the logging device), so the other device's running workout stays the only active one; later
-- LogSets of that device land in it and move finished_at to the last doneAt
-- (decisions/commands.md). EditSet still needs the workout.

-- LogSet / EditSet `restore` (shared lostSetSchema), strict, now with the workout's start fields.
create or replace function public.cmd_lost_set_valid(r jsonb)
returns boolean
language sql
immutable
as $$
  select public.cmd_keys_valid(r, '{workoutId,workout,exerciseId,position,set}')
    and public.cmd_keys_valid(r -> 'workout',
      '{templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}')
    and public.cmd_card_sets_valid(jsonb_build_array(r -> 'set'));
$$;

-- workoutForLostSet: null when the lost set's workout can take it (brought back for a LogSet,
-- or finished_at moved to a later doneAt), else why not.
create or replace function public.cmd_lost_set_workout(
  p_user_id uuid, p_device_id uuid, p_payload jsonb, p_client_ts timestamptz, p_log_set boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := (p_payload -> 'restore' ->> 'workoutId')::uuid;
  v_done_at timestamptz := (p_payload ->> 'doneAt')::timestamptz;
  w public.workouts;
  n public.workouts;
begin
  select * into w from public.workouts where id = v_id;
  if w.id is null and p_log_set then
    n := jsonb_populate_record(null::public.workouts,
      public.cmd_snake_keys(p_payload -> 'restore' -> 'workout'));
    if n.started_at > v_done_at then
      return 'finish_before_start';
    end if;
    if not (public.cmd_is_owned('public.templates', n.template_id, p_user_id)
        and public.cmd_is_owned('public.template_versions', n.template_version_id, p_user_id)
        and public.cmd_is_owned('public.program_round_items', n.program_round_item_id, p_user_id)) then
      return 'invalid_payload';
    end if;
    insert into public.workouts (id, user_id, template_id, template_version_id,
      program_round_item_id, started_at, finished_at, finish_kind, default_rest_sec,
      display_unit, active_device_id, client_ts)
    values (v_id, p_user_id, n.template_id, n.template_version_id, n.program_round_item_id,
      n.started_at, v_done_at, 'auto', n.default_rest_sec, n.display_unit, p_device_id,
      p_client_ts);
    return null;
  elsif w.id is null or w.user_id <> p_user_id or w.deleted_at is not null then
    return 'workout_not_found';
  elsif not p_log_set or w.finished_at is null then
    return null;
  elsif w.finish_kind is distinct from 'auto' or w.active_device_id is distinct from p_device_id then
    return 'workout_finished';
  end if;
  update public.workouts
    set finished_at = v_done_at, client_ts = greatest(client_ts, p_client_ts)
    where id = v_id and finished_at < v_done_at;
  return null;
end;
$$;

-- findOrRestoreSet when the set is gone (0031), with the workout readied first.
create or replace function public.cmd_restore_lost_set(
  p_user_id uuid, p_device_id uuid, p_payload jsonb, p_client_ts timestamptz, p_log_set boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb := p_payload -> 'restore';
  v_workout uuid := (r ->> 'workoutId')::uuid;
  v_card uuid := (p_payload ->> 'workoutExerciseId')::uuid;
  v_card_workout uuid;
  v_exercise uuid;
  v_position integer;
  v_set_no integer := (r -> 'set' ->> 'setNo')::integer;
  v_refusal text;
begin
  if r -> 'set' ->> 'id' is distinct from p_payload ->> 'setId' then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_lost_set_workout(p_user_id, p_device_id, p_payload, p_client_ts, p_log_set);
  if v_refusal is not null then
    return v_refusal;
  end if;
  select c.workout_id into v_card_workout from public.workout_exercises c
  where c.id = v_card and c.user_id = p_user_id;
  if v_card_workout is not null and v_card_workout <> v_workout then
    return 'workout_exercise_mismatch';
  elsif v_card_workout is null then
    v_exercise := public.cmd_live_exercise(p_user_id, (r ->> 'exerciseId')::uuid);
    if v_exercise is null then
      return 'exercise_not_found';
    end if;
    v_position := least((r ->> 'position')::integer,
      (select count(*) from public.workout_exercises c where c.workout_id = v_workout)::integer);
    perform public.cmd_shift_cards(v_workout, v_position, 1, p_client_ts);
    perform public.cmd_insert_card(p_user_id, jsonb_build_object('workoutExerciseId', v_card),
      v_workout, v_position, v_exercise, null, p_client_ts);
  end if;
  if exists (select 1 from public.sets s where s.workout_exercise_id = v_card and s.set_no = v_set_no) then
    select max(s.set_no) + 1 into v_set_no from public.sets s where s.workout_exercise_id = v_card;
  end if;
  perform public.cmd_insert_set(p_user_id, (r -> 'set') || jsonb_build_object(
    'workoutExerciseId', v_card, 'setNo', v_set_no), p_client_ts);
  return null;
end;
$$;

-- The set a LogSet / EditSet names (0031), now knowing the device that sends it.
create or replace function public.cmd_set_or_restore(
  p_user_id uuid, p_device_id uuid, p_payload jsonb, p_client_ts timestamptz, p_log_set boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text := public.cmd_set_refusal(p_user_id, p_payload);
begin
  if v_refusal = 'set_not_found' and p_payload ? 'restore' then
    return public.cmd_restore_lost_set(p_user_id, p_device_id, p_payload, p_client_ts, p_log_set);
  end if;
  return v_refusal;
end;
$$;
