-- 0030: a set logged or fixed on another phone brings its card back, and ReplaceExercise puts
-- a new card in place of the old one (docs/knowledge-map/decisions/commands.md), forward-only
-- over 0017 / 0028. Mirrors packages/shared apply-log-set, apply-edit-set, restore-lost-set and
-- apply-replace-exercise: same refusal codes in the same order, same rows.

-- liveExerciseId: the caller's row, or the caller's live row it was merged into; a merge link
-- to anything else (another account, a merged row) is not followed: null.
create or replace function public.cmd_live_exercise(p_user_id uuid, p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select case when e.merged_into is null then e.id else t.id end
  from public.user_exercises e
  left join public.user_exercises t
    on t.id = e.merged_into and t.user_id = p_user_id and t.merged_into is null
  where e.id = p_id and e.user_id = p_user_id;
$$;

-- checkNotWrittenLater of a card: the card (and with children its sets and note) was written
-- by a command with a later clientTs, so a delete must not remove it.
create or replace function public.cmd_card_written_later(
  p_card_id uuid, p_client_ts timestamptz, p_children boolean)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.workout_exercises c where c.id = p_card_id and c.client_ts > p_client_ts)
    or (p_children and (
      exists (select 1 from public.sets s where s.workout_exercise_id = p_card_id and s.client_ts > p_client_ts)
      or exists (select 1 from public.notes n where n.workout_exercise_id = p_card_id and n.client_ts > p_client_ts)));
$$;

-- Keys of a card's content (shared cardContentSchema) and its strict check.
create or replace function public.cmd_card_content_valid(p jsonb)
returns boolean
language sql
immutable
as $$
  select public.cmd_keys_valid(p, '{workoutExerciseId,exerciseId,plannedPosition,status,skipReason,skippedAt,restSec,supersetGroupId,sets,note}')
    and public.cmd_card_sets_valid(p -> 'sets')
    and (jsonb_typeof(p -> 'note') = 'null' or public.cmd_keys_valid(p -> 'note', '{noteId,text}'));
$$;

-- A card row from its content at a place, then its sets and note; owner and LWW clock are
-- the command's. The caller has checked every reference.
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
    planned_position, status, skip_reason, skipped_at, rest_sec, superset_group_id,
    replaced_from_exercise_id, client_ts)
  values ((p ->> 'workoutExerciseId')::uuid, p_user_id, p_workout_id, p_exercise_id, p_position,
    r.planned_position, coalesce(r.status, 'pending'), r.skip_reason, r.skipped_at, r.rest_sec,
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

-- The checks a new card's content passes (AddExercise, ReplaceExercise), after its place.
create or replace function public.cmd_new_card_refusal(p_user_id uuid, p jsonb)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from public.workout_exercises c
                 where c.id = (p ->> 'workoutExerciseId')::uuid) then 'workout_exercise_exists'
    when p ->> 'supersetGroupId' is not null then 'superset_group_not_found'
    when exists (select 1 from public.notes n where n.id = (p -> 'note' ->> 'noteId')::uuid)
      then 'note_exists'
    when public.cmd_card_sets_taken(p -> 'sets') then 'set_exists'
  end;
$$;

-- "+ exercise" (0028) on the helpers above; same order: workout, card id, exercises, group,
-- note, sets; the position is clamped to the end.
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
  if not (public.cmd_keys_valid(p, '{workoutExerciseId,workoutId,exerciseId,position,plannedPosition,status,skipReason,skippedAt,restSec,supersetGroupId,replacedFromExerciseId,sets,note}')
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

-- "Replace": a new card takes the old card's place. Running workout: the old card goes with its
-- sets and note (never over done sets), the new one brings its own. Finished workout: the old
-- card's sets and note move to the new card, which brings none.
create or replace function public.apply_replace_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  p jsonb := p_payload -> 'card';
  c public.workout_exercises;
  v_new_id uuid := (p_payload -> 'card' ->> 'workoutExerciseId')::uuid;
  v_exercise uuid;
  v_original uuid;
  v_running boolean;
begin
  if not (public.cmd_keys_valid(p_payload, '{workoutExerciseId,card}') and public.cmd_card_content_valid(p)) then
    return 'invalid_payload';
  end if;
  if public.cmd_card_refusal(p_user_id, (p_payload ->> 'workoutExerciseId')::uuid) is not null then
    return public.cmd_card_refusal(p_user_id, (p_payload ->> 'workoutExerciseId')::uuid);
  end if;
  v_exercise := public.cmd_live_exercise(p_user_id, (p ->> 'exerciseId')::uuid);
  if v_exercise is null then
    return 'exercise_not_found';
  end if;
  select * into c from public.workout_exercises where id = (p_payload ->> 'workoutExerciseId')::uuid;
  select w.finished_at is null into v_running from public.workouts w where w.id = c.workout_id;
  if not v_running and (jsonb_array_length(p -> 'sets') > 0 or jsonb_typeof(p -> 'note') <> 'null') then
    return 'invalid_payload';
  end if;
  if v_running and exists (select 1 from public.sets s where s.workout_exercise_id = c.id and s.status = 'done') then
    return 'workout_exercise_has_done_sets';
  end if;
  if public.cmd_card_written_later(c.id, p_client_ts, v_running) then
    return 'written_later';
  end if;
  if public.cmd_new_card_refusal(p_user_id, p) is not null then
    return public.cmd_new_card_refusal(p_user_id, p);
  end if;
  v_original := coalesce(c.replaced_from_exercise_id, c.exercise_id);
  perform public.cmd_insert_card(p_user_id, p - 'sets' - 'note', c.workout_id, c.position, v_exercise,
    case when v_exercise = v_original then null else v_original end, p_client_ts);
  if v_running then
    delete from public.notes where workout_exercise_id = c.id;
    delete from public.sets where workout_exercise_id = c.id;
  else
    update public.notes set workout_exercise_id = v_new_id, client_ts = greatest(client_ts, p_client_ts)
      where workout_exercise_id = c.id;
    update public.sets set workout_exercise_id = v_new_id, client_ts = greatest(client_ts, p_client_ts)
      where workout_exercise_id = c.id;
  end if;
  delete from public.workout_exercises where id = c.id;
  perform public.cmd_insert_card_sets(p_user_id, v_new_id, p -> 'sets', p_client_ts);
  if jsonb_typeof(p -> 'note') = 'object' then
    insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
    values ((p -> 'note' ->> 'noteId')::uuid, p_user_id, c.workout_id, v_new_id, p -> 'note' ->> 'text', p_client_ts);
  end if;
  return null;
end;
$$;
