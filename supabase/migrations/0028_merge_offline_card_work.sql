-- 0028: work done offline on a second device merges instead of being refused
-- (docs/knowledge-map/decisions/commands.md), forward-only over 0016 / 0025 / 0027:
--   AddExercise clamps its position to the end; ReorderExercise applies to the cards it knows,
--   the others follow in their order; a second library row of a catalog exercise is kept as a
--   row merged into the live one and every card naming it lands on the live row.
-- Also: ReplaceExercise in a finished workout keeps the card's sets; UpsertExercise refuses an
-- unknown catalog exercise like the shared applier; DiscardWorkout deletes notes explicitly.

-- One live library row per catalog exercise; merged rows keep their catalog link.
drop index public.user_exercises_catalog_idx;
create unique index user_exercises_catalog_idx
  on public.user_exercises (user_id, catalog_id) where catalog_id is not null and merged_into is null;

-- liveExerciseId: the caller's row, or the row it was merged into; null when not the caller's.
create or replace function public.cmd_live_exercise(p_user_id uuid, p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(e.merged_into, e.id) from public.user_exercises e
  where e.id = p_id and e.user_id = p_user_id;
$$;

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
  r.exercise_id := public.cmd_live_exercise(p_user_id, r.exercise_id);
  if r.exercise_id is null then
    return 'exercise_not_found';
  end if;
  if r.replaced_from_exercise_id is not null then
    r.replaced_from_exercise_id := public.cmd_live_exercise(p_user_id, r.replaced_from_exercise_id);
    if r.replaced_from_exercise_id is null then
      return 'exercise_not_found';
    end if;
  end if;
  if r.superset_group_id is not null then
    return 'superset_group_not_found';
  end if;
  if exists (select 1 from public.notes n where n.id = (p -> 'note' ->> 'noteId')::uuid) then
    return 'note_exists';
  end if;
  if public.cmd_card_sets_taken(p -> 'sets') then
    return 'set_exists';
  end if;
  r.position := least(r.position,
    (select count(*) from public.workout_exercises c where c.workout_id = r.workout_id)::integer);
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

-- Running workout: the payload's sets replace the card's, never over done sets. Finished
-- workout (fixing history): the card keeps all its sets and changes only its exercise.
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
  v_running boolean;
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
  v_new := public.cmd_live_exercise(p_user_id, (p_payload ->> 'newExerciseId')::uuid);
  if v_new is null then
    return 'exercise_not_found';
  end if;
  select * into c from public.workout_exercises where id = (p_payload ->> 'workoutExerciseId')::uuid;
  select w.finished_at is null into v_running from public.workouts w where w.id = c.workout_id;
  if not v_running and jsonb_array_length(p_payload -> 'sets') > 0 then
    return 'invalid_payload';
  end if;
  if v_running and exists (select 1 from public.sets s
                           where s.workout_exercise_id = c.id and s.status = 'done') then
    return 'workout_exercise_has_done_sets';
  end if;
  if public.cmd_card_sets_taken(p_payload -> 'sets') then
    return 'set_exists';
  end if;
  v_original := coalesce(c.replaced_from_exercise_id, c.exercise_id);
  if v_running then
    delete from public.sets where workout_exercise_id = c.id;
  end if;
  update public.workout_exercises set exercise_id = v_new,
    replaced_from_exercise_id = case when v_new = v_original then null else v_original end,
    client_ts = greatest(client_ts, p_client_ts)
  where id = c.id;
  perform public.cmd_insert_card_sets(p_user_id, c.id, p_payload -> 'sets', p_client_ts);
  return null;
end;
$$;
