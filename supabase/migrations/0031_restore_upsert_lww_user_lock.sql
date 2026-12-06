-- 0031: forward-only over 0017 / 0020 / 0029. LogSet and EditSet bring a removed set back
-- with its card (restore); a second library row's fields reach the live row by LWW; clients
-- never write merged_into; batches of one user apply one after another.

-- LogSet / EditSet `restore` (shared lostSetSchema), strict.
create or replace function public.cmd_lost_set_valid(r jsonb)
returns boolean
language sql
immutable
as $$
  select public.cmd_keys_valid(r, '{workoutId,exerciseId,position,set}')
    and public.cmd_card_sets_valid(jsonb_build_array(r -> 'set'));
$$;

-- findOrRestoreSet when the set is gone: the card returns (own id, live exercise, old place
-- clamped to the end) unless it is still there, then the set (after the last one if its number
-- was taken). null when restored, else the refusal.
create or replace function public.cmd_restore_lost_set(
  p_user_id uuid, p_payload jsonb, p_client_ts timestamptz, p_require_open boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb := p_payload -> 'restore';
  w public.workouts;
  v_card uuid := (p_payload ->> 'workoutExerciseId')::uuid;
  v_card_workout uuid;
  v_exercise uuid;
  v_position integer;
  v_set_no integer := (r -> 'set' ->> 'setNo')::integer;
begin
  if r -> 'set' ->> 'id' is distinct from p_payload ->> 'setId' then
    return 'invalid_payload';
  end if;
  select * into w from public.workouts
  where id = (r ->> 'workoutId')::uuid and user_id = p_user_id and deleted_at is null;
  if w.id is null then
    return 'workout_not_found';
  elsif p_require_open and w.finished_at is not null then
    return 'workout_finished';
  end if;
  select c.workout_id into v_card_workout from public.workout_exercises c
  where c.id = v_card and c.user_id = p_user_id;
  if v_card_workout is not null and v_card_workout <> w.id then
    return 'workout_exercise_mismatch';
  elsif v_card_workout is null then
    v_exercise := public.cmd_live_exercise(p_user_id, (r ->> 'exerciseId')::uuid);
    if v_exercise is null then
      return 'exercise_not_found';
    end if;
    v_position := least((r ->> 'position')::integer,
      (select count(*) from public.workout_exercises c where c.workout_id = w.id)::integer);
    perform public.cmd_shift_cards(w.id, v_position, 1, p_client_ts);
    perform public.cmd_insert_card(p_user_id, jsonb_build_object('workoutExerciseId', v_card),
      w.id, v_position, v_exercise, null, p_client_ts);
  end if;
  if exists (select 1 from public.sets s where s.workout_exercise_id = v_card and s.set_no = v_set_no) then
    select max(s.set_no) + 1 into v_set_no from public.sets s where s.workout_exercise_id = v_card;
  end if;
  perform public.cmd_insert_set(p_user_id, (r -> 'set') || jsonb_build_object(
    'workoutExerciseId', v_card, 'setNo', v_set_no), p_client_ts);
  return null;
end;
$$;

-- The set a LogSet / EditSet names: null when it is there (or was brought back), else why not.
create or replace function public.cmd_set_or_restore(
  p_user_id uuid, p_payload jsonb, p_client_ts timestamptz, p_require_open boolean)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text := public.cmd_set_refusal(p_user_id, p_payload);
begin
  if v_refusal = 'set_not_found' and p_payload ? 'restore' then
    return public.cmd_restore_lost_set(p_user_id, p_payload, p_client_ts, p_require_open);
  end if;
  return v_refusal;
end;
$$;

-- "✓" (0017) with restore: a set brought back was checked against its workout already.
create or replace function public.apply_log_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.sets;
  v_restored boolean;
  v_refusal text;
begin
  if not (public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,doneAt}' || public.cmd_set_value_keys(), '{restore}')
      and (not p_payload ? 'restore' or public.cmd_lost_set_valid(p_payload -> 'restore'))) then
    return 'invalid_payload';
  end if;
  v_restored := not exists (select 1 from public.sets where id = (p_payload ->> 'setId')::uuid and user_id = p_user_id);
  v_refusal := public.cmd_set_or_restore(p_user_id, p_payload, p_client_ts, true);
  if v_refusal is not null then
    return v_refusal;
  end if;
  select * into s from public.sets where id = (p_payload ->> 'setId')::uuid;
  if s.status = 'done' then
    return 'set_already_done';
  end if;
  v_refusal := case when v_restored then null else public.cmd_set_workout_refusal(p_user_id, s.id) end;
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

-- Fix a set (0017) with restore: only the given fields change; a removed set comes back first.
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
  if not (public.cmd_keys_valid(p_payload - 'restore', '{setId,workoutExerciseId}',
            array_remove(public.cmd_set_value_keys(), 'rpe'), 1)
      and (not p_payload ? 'restore' or public.cmd_lost_set_valid(p_payload -> 'restore'))) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_or_restore(p_user_id, p_payload, p_client_ts, false);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid, p_payload - 'restore', p_client_ts);
  return null;
end;
$$;
