-- 0049: a skip has no reason (decision of the author, requirements "Пропуск и замена"): the
-- reason chips are gone, so SkipExercise carries only the card and the time, and the column
-- goes with its check (the constraint that tied it to the status is rebuilt on skipped_at).
-- Every function that wrote or validated skip_reason / skipReason is redefined without it.

alter table public.workout_exercises drop column skip_reason;
alter table public.workout_exercises
  add constraint workout_exercises_skipped_at_only_when_skipped
    check (status = 'skipped' or skipped_at is null);

-- "Skip": the card turns grey (0024 without the reason).
create or replace function public.apply_skip_exercise(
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
  if not public.cmd_keys_valid(p_payload, '{workoutExerciseId,skippedAt}')
      or jsonb_typeof(p_payload -> 'skippedAt') <> 'string' then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutExerciseId')::uuid;
  v_refusal := public.cmd_card_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if exists (select 1 from public.workout_exercises where id = v_id and status = 'done') then
    return 'workout_exercise_done';
  end if;
  update public.workout_exercises set status = 'skipped',
    skipped_at = (p_payload ->> 'skippedAt')::timestamptz,
    client_ts = greatest(client_ts, p_client_ts)
  where id = v_id;
  return null;
end;
$$;

-- "Bring back": a skipped card is pending again (0024).
create or replace function public.apply_unskip_exercise(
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
  if not public.cmd_keys_valid(p_payload, '{workoutExerciseId}') then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutExerciseId')::uuid;
  v_refusal := public.cmd_card_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if not exists (select 1 from public.workout_exercises where id = v_id and status = 'skipped') then
    return 'workout_exercise_not_skipped';
  end if;
  update public.workout_exercises set status = 'pending', skipped_at = null,
    client_ts = greatest(client_ts, p_client_ts)
  where id = v_id;
  return null;
end;
$$;

-- Keys of a card's content (0030).
create or replace function public.cmd_card_content_valid(p jsonb)
returns boolean
language sql
immutable
as $$
  select public.cmd_keys_valid(p, '{workoutExerciseId,exerciseId,plannedPosition,status,skippedAt,restSec,supersetGroupId,sets,note}')
    and public.cmd_card_sets_valid(p -> 'sets')
    and (jsonb_typeof(p -> 'note') = 'null' or public.cmd_keys_valid(p -> 'note', '{noteId,text}'));
$$;

-- A card row from its content (0030).
create or replace function public.cmd_insert_card(
  p_user_id uuid, p jsonb, p_workout_id uuid, p_position integer, p_exercise_id uuid,
  p_replaced_from uuid, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.workout_exercises;
begin
  r := jsonb_populate_record(null::public.workout_exercises, public.cmd_snake_keys(p - 'sets' - 'note'));
  insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position,
    planned_position, status, skipped_at, rest_sec, superset_group_id,
    replaced_from_exercise_id, client_ts)
  values ((p ->> 'workoutExerciseId')::uuid, p_user_id, p_workout_id, p_exercise_id, p_position,
    r.planned_position, coalesce(r.status, 'pending'), r.skipped_at, r.rest_sec,
    r.superset_group_id, p_replaced_from, p_client_ts);
  perform public.cmd_insert_card_sets(p_user_id, (p ->> 'workoutExerciseId')::uuid,
    coalesce(p -> 'sets', '[]'), p_client_ts);
  if jsonb_typeof(p -> 'note') = 'object' then
    insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
    values ((p -> 'note' ->> 'noteId')::uuid, p_user_id, p_workout_id,
      (p ->> 'workoutExerciseId')::uuid, p -> 'note' ->> 'text', p_client_ts);
  end if;
end;
$$;

-- "+ exercise" (0030).
create or replace function public.apply_add_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  p jsonb := p_payload;
  v_workout uuid := (p ->> 'workoutId')::uuid;
  v_exercise uuid;
  v_from uuid;
  v_position integer;
begin
  if not (public.cmd_keys_valid(p, '{workoutExerciseId,workoutId,exerciseId,position,plannedPosition,status,skippedAt,restSec,supersetGroupId,replacedFromExerciseId,sets,note}')
      and public.cmd_card_content_valid(p - 'workoutId' - 'position' - 'replacedFromExerciseId')) then
    return 'invalid_payload';
  end if;
  if not exists (select 1 from public.workouts w
                 where w.id = v_workout and w.user_id = p_user_id and w.deleted_at is null) then
    return 'workout_not_found';
  end if;
  if exists (select 1 from public.workout_exercises c where c.id = (p ->> 'workoutExerciseId')::uuid) then
    return 'workout_exercise_exists';
  end if;
  v_exercise := public.cmd_live_exercise(p_user_id, (p ->> 'exerciseId')::uuid);
  v_from := public.cmd_live_exercise(p_user_id, (p ->> 'replacedFromExerciseId')::uuid);
  if v_exercise is null or (p ->> 'replacedFromExerciseId' is not null and v_from is null) then
    return 'exercise_not_found';
  end if;
  if public.cmd_new_card_refusal(p_user_id, p) is not null then
    return public.cmd_new_card_refusal(p_user_id, p);
  end if;
  v_position := least((p ->> 'position')::integer,
    (select count(*) from public.workout_exercises c where c.workout_id = v_workout)::integer);
  perform public.cmd_shift_cards(v_workout, v_position, 1, p_client_ts);
  perform public.cmd_insert_card(p_user_id, p, v_workout, v_position, v_exercise, v_from, p_client_ts);
  return null;
end;
$$;

-- replacedWorkoutSchema (0041).
create or replace function public.cmd_replaced_workout_valid(r jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
  if r ->> 'kind' = 'reopen' then
    return public.cmd_keys_valid(r, '{kind,workoutId}');
  end if;
  if not (r ->> 'kind' = 'restore'
      and public.cmd_keys_valid(r, '{kind,workoutId,workout,cards,notes,draft}')
      and public.cmd_keys_valid(r -> 'workout',
        '{templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}')
      and jsonb_typeof(r -> 'cards') = 'array' and jsonb_typeof(r -> 'notes') = 'array'
      and jsonb_array_length(r -> 'notes') <= 1
      and (jsonb_typeof(r -> 'draft') = 'null' or public.cmd_keys_valid(r -> 'draft',
        '{workoutExerciseId,setId,weightKg,reps,seconds,distanceM,rpe,inputUnit,inputValue}'))) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(r -> 'cards') c
             where not (public.cmd_keys_valid(c, '{workoutExerciseId,exerciseId,plannedPosition,status,skippedAt,restSec,supersetGroupId,replacedFromExerciseId,sets,note}')
               and jsonb_typeof(c -> 'sets') = 'array'
               and (jsonb_typeof(c -> 'note') = 'null' or public.cmd_keys_valid(c -> 'note', '{noteId,text}'))))
      or exists (select 1 from jsonb_array_elements(r -> 'cards') c, jsonb_array_elements(c -> 'sets') s
                 where not public.cmd_keys_valid(s, '{id,setNo,roundNo,setType,typeSource,inputUnit,plannedWeightKg,plannedReps,plannedSeconds,plannedRestSec}'))
      or exists (select 1 from jsonb_array_elements(r -> 'notes') n
                 where not public.cmd_keys_valid(n, '{noteId,text}')) then
    return false;
  end if;
  return (select count(distinct c ->> 'workoutExerciseId') = count(*)
          from jsonb_array_elements(r -> 'cards') c)
    and (select count(distinct s ->> 'id') = count(*)
         from jsonb_array_elements(r -> 'cards') c, jsonb_array_elements(c -> 'sets') s)
    and (select count(distinct n ->> 'noteId') = count(*) from (
           select c -> 'note' as n from jsonb_array_elements(r -> 'cards') c
           where jsonb_typeof(c -> 'note') = 'object'
           union all select n from jsonb_array_elements(r -> 'notes') n) notes);
end;
$$;
