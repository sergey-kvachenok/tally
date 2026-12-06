-- 0024: apply_<kind> for the feed's cards (contract in 0016): AddExercise, RemoveExercise,
-- ReplaceExercise, SkipExercise, UnskipExercise, ReorderExercise. Each mirrors
-- packages/shared/src/commands/apply/apply-<kind>.ts: same refusal codes in the same order,
-- same rows. Cards of a workout stay at positions 0..n-1: a card entering at p moves the
-- cards at or after p down by one, a card leaving p moves the cards after it up by one.

-- A non-empty JSON array of distinct strings (shared distinctIdsSchema; casts check uuids).
create or replace function public.cmd_distinct_ids(p jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p) = 'array' and jsonb_array_length(p) > 0
    and not exists (select 1 from jsonb_array_elements(p) e where jsonb_typeof(e) <> 'string')
    and (select count(distinct e) from jsonb_array_elements_text(p) e) = jsonb_array_length(p);
$$;

-- Keys of a payload set (shared cardSetSchema): a set row without owner, card, clocks, overrun.
create or replace function public.cmd_card_set_keys()
returns text[]
language sql
immutable
as $$
  select '{id,setNo,roundNo,setType,typeSource,status,plannedWeightKg,plannedReps,plannedSeconds,startedAt,doneAt}'::text[]
    || public.cmd_set_value_keys();
$$;

-- cardSetsSchema: an array of strict sets whose ids and set numbers never repeat.
create or replace function public.cmd_card_sets_valid(p jsonb)
returns boolean
language sql
immutable
as $$
  select jsonb_typeof(p) = 'array'
    and not exists (select 1 from jsonb_array_elements(p) s
                    where not public.cmd_keys_valid(s, public.cmd_card_set_keys()))
    and (select count(distinct s ->> 'id') from jsonb_array_elements(p) s) = jsonb_array_length(p)
    and (select count(distinct s ->> 'setNo') from jsonb_array_elements(p) s) = jsonb_array_length(p);
$$;

-- checkNewCardSets: a set id is free in every account.
create or replace function public.cmd_card_sets_taken(p jsonb)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from jsonb_array_elements(p) s
                 join public.sets x on x.id = (s ->> 'id')::uuid);
$$;

-- cardSetChanges: the payload sets become rows of the card; owner and LWW clock are the command's.
create or replace function public.cmd_insert_card_sets(
  p_user_id uuid, p_card_id uuid, p jsonb, p_client_ts timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  select public.cmd_insert_set(p_user_id,
    s || jsonb_build_object('workoutExerciseId', p_card_id), p_client_ts)
  from jsonb_array_elements(p) s;
$$;

-- findCardInWorkout: the caller's card whose workout is not in the trash.
create or replace function public.cmd_card_refusal(p_user_id uuid, p_card_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when c.id is null then 'workout_exercise_not_found'
    when w.id is null then 'workout_not_found'
  end
  from (select 1) one
  left join public.workout_exercises c on c.id = p_card_id and c.user_id = p_user_id
  left join public.workouts w on w.id = c.workout_id and w.deleted_at is null;
$$;

-- shiftCards: delta 1 moves cards at or after p down, delta -1 moves cards after p up.
create or replace function public.cmd_shift_cards(
  p_workout_id uuid, p_position integer, p_delta integer, p_client_ts timestamptz)
returns void
language sql
security definer
set search_path = public
as $$
  update public.workout_exercises
  set position = position + p_delta, client_ts = greatest(client_ts, p_client_ts)
  where workout_id = p_workout_id
    and (position > p_position or (p_delta = 1 and position = p_position));
$$;

-- "⋯ → Remove": the card goes with its sets and note; the cards after it move up.
create or replace function public.apply_remove_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.workout_exercises;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutExerciseId}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_card_refusal(p_user_id, (p_payload ->> 'workoutExerciseId')::uuid);
  if v_refusal is not null then
    return v_refusal;
  end if;
  select * into c from public.workout_exercises where id = (p_payload ->> 'workoutExerciseId')::uuid;
  delete from public.notes where workout_exercise_id = c.id;
  delete from public.sets where workout_exercise_id = c.id;
  delete from public.workout_exercises where id = c.id;
  perform public.cmd_shift_cards(c.workout_id, c.position, -1, p_client_ts);
  return null;
end;
$$;

-- "Skip": the card turns grey with an optional reason; again on a skipped card = new reason.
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
  if not public.cmd_keys_valid(p_payload, '{workoutExerciseId,reason,skippedAt}')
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
  update public.workout_exercises set status = 'skipped', skip_reason = p_payload ->> 'reason',
    skipped_at = (p_payload ->> 'skippedAt')::timestamptz,
    client_ts = greatest(client_ts, p_client_ts)
  where id = v_id;
  return null;
end;
$$;

-- "Bring back": a skipped card is pending again.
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
  update public.workout_exercises set status = 'pending', skip_reason = null, skipped_at = null,
    client_ts = greatest(client_ts, p_client_ts)
  where id = v_id;
  return null;
end;
$$;
