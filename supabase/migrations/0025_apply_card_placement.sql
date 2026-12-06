-- 0025: apply_<kind> that place cards (contract in 0016, helpers in 0024): AddExercise,
-- ReplaceExercise, ReorderExercise. Same refusal order as the shared appliers.

-- "+ exercise" (also the undo of Remove): the card enters at its position with its sets and
-- note. Superset groups are created by GroupSuperset (S4); until then none can be named.
create or replace function public.apply_add_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  p jsonb := p_payload;
  r public.workout_exercises;
begin
  if not (public.cmd_keys_valid(p, '{workoutExerciseId,workoutId,exerciseId,position,plannedPosition,status,skipReason,skippedAt,restSec,supersetGroupId,replacedFromExerciseId,sets,note}')
      and public.cmd_card_sets_valid(p -> 'sets')
      and (jsonb_typeof(p -> 'note') = 'null' or public.cmd_keys_valid(p -> 'note', '{noteId,text}'))) then
    return 'invalid_payload';
  end if;
  r := jsonb_populate_record(null::public.workout_exercises, public.cmd_snake_keys(p - 'sets' - 'note'));
  r.id := (p ->> 'workoutExerciseId')::uuid;
  if not exists (select 1 from public.workouts w
                 where w.id = r.workout_id and w.user_id = p_user_id and w.deleted_at is null) then
    return 'workout_not_found';
  end if;
  if exists (select 1 from public.workout_exercises c where c.id = r.id) then
    return 'workout_exercise_exists';
  end if;
  if not (public.cmd_is_owned('public.user_exercises', r.exercise_id, p_user_id)
      and public.cmd_is_owned('public.user_exercises', r.replaced_from_exercise_id, p_user_id)) then
    return 'exercise_not_found';
  end if;
  if r.superset_group_id is not null then
    return 'superset_group_not_found';
  end if;
  if r.position > (select count(*) from public.workout_exercises c where c.workout_id = r.workout_id) then
    return 'position_out_of_range';
  end if;
  if exists (select 1 from public.notes n where n.id = (p -> 'note' ->> 'noteId')::uuid) then
    return 'note_exists';
  end if;
  if public.cmd_card_sets_taken(p -> 'sets') then
    return 'set_exists';
  end if;
  perform public.cmd_shift_cards(r.workout_id, r.position, 1, p_client_ts);
  insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position,
    planned_position, status, skip_reason, skipped_at, rest_sec, superset_group_id,
    replaced_from_exercise_id, client_ts)
  values (r.id, p_user_id, r.workout_id, r.exercise_id, r.position, r.planned_position, r.status,
    r.skip_reason, r.skipped_at, r.rest_sec, r.superset_group_id, r.replaced_from_exercise_id,
    p_client_ts);
  perform public.cmd_insert_card_sets(p_user_id, r.id, p -> 'sets', p_client_ts);
  if jsonb_typeof(p -> 'note') = 'object' then
    insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
    values ((p -> 'note' ->> 'noteId')::uuid, p_user_id, r.workout_id, r.id,
      p -> 'note' ->> 'text', p_client_ts);
  end if;
  return null;
end;
$$;

-- "Replace": the card keeps its place, takes the new exercise and its sets; replaced_from keeps
-- the card's first exercise and clears when the card returns to it. Done sets are never lost.
create or replace function public.apply_replace_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.workout_exercises;
  v_new uuid;
  v_original uuid;
  v_refusal text;
begin
  if not (public.cmd_keys_valid(p_payload, '{workoutExerciseId,newExerciseId,sets}')
      and public.cmd_card_sets_valid(p_payload -> 'sets')) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_card_refusal(p_user_id, (p_payload ->> 'workoutExerciseId')::uuid);
  if v_refusal is not null then
    return v_refusal;
  end if;
  v_new := (p_payload ->> 'newExerciseId')::uuid;
  if v_new is null or not public.cmd_is_owned('public.user_exercises', v_new, p_user_id) then
    return 'exercise_not_found';
  end if;
  select * into c from public.workout_exercises where id = (p_payload ->> 'workoutExerciseId')::uuid;
  if exists (select 1 from public.sets s where s.workout_exercise_id = c.id and s.status = 'done') then
    return 'workout_exercise_has_done_sets';
  end if;
  if public.cmd_card_sets_taken(p_payload -> 'sets') then
    return 'set_exists';
  end if;
  v_original := coalesce(c.replaced_from_exercise_id, c.exercise_id);
  delete from public.sets where workout_exercise_id = c.id;
  update public.workout_exercises set exercise_id = v_new,
    replaced_from_exercise_id = case when v_new = v_original then null else v_original end,
    client_ts = greatest(client_ts, p_client_ts)
  where id = c.id;
  perform public.cmd_insert_card_sets(p_user_id, c.id, p_payload -> 'sets', p_client_ts);
  return null;
end;
$$;

-- Drag handle or the move on a first "✓": every card of the workout once, positions 0..n-1.
create or replace function public.apply_reorder_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workout uuid;
  v_order jsonb := p_payload -> 'order';
begin
  if not (public.cmd_keys_valid(p_payload, '{workoutId,order,source}')
      and public.cmd_distinct_ids(v_order)
      and coalesce(p_payload ->> 'source' in ('manual', 'auto'), false)) then
    return 'invalid_payload';
  end if;
  v_workout := (p_payload ->> 'workoutId')::uuid;
  if not exists (select 1 from public.workouts w
                 where w.id = v_workout and w.user_id = p_user_id and w.deleted_at is null) then
    return 'workout_not_found';
  end if;
  if (select count(*) from public.workout_exercises c where c.workout_id = v_workout)
        <> jsonb_array_length(v_order)
      or exists (select 1 from jsonb_array_elements_text(v_order) o(id)
                 where not exists (select 1 from public.workout_exercises c
                                   where c.id = o.id::uuid and c.workout_id = v_workout)) then
    return 'order_mismatch';
  end if;
  update public.workout_exercises c
  set position = o.ord - 1, client_ts = greatest(c.client_ts, p_client_ts)
  from jsonb_array_elements_text(v_order) with ordinality o(id, ord)
  where c.id = o.id::uuid and c.position <> o.ord - 1;
  return null;
end;
$$;
