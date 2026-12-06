-- 0033: a delete never removes a row a later command wrote (by client_ts: another device's work
-- that reached the server first); it is refused with written_later and the deleting phone
-- repairs (decisions/commands.md). Forward-only over 0018 / 0024 / 0029; helper in 0030.

-- "⋯ → Remove" (0024).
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
  if public.cmd_card_written_later(c.id, p_client_ts, true) then
    return 'written_later';
  end if;
  delete from public.notes where workout_exercise_id = c.id;
  delete from public.sets where workout_exercise_id = c.id;
  delete from public.workout_exercises where id = c.id;
  perform public.cmd_shift_cards(c.workout_id, c.position, -1, p_client_ts);
  return null;
end;
$$;

-- Remove a set (0018).
create or replace function public.apply_delete_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if exists (select 1 from public.sets s where s.id = (p_payload ->> 'setId')::uuid
             and s.client_ts > p_client_ts) then
    return 'written_later';
  end if;
  delete from public.sets where id = (p_payload ->> 'setId')::uuid;
  return null;
end;
$$;

-- "Start new" (0029).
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
  if exists (select 1 from public.workouts w where w.id = v_id and w.client_ts > p_client_ts)
      or exists (select 1 from public.workout_exercises c
                 where c.workout_id = v_id and public.cmd_card_written_later(c.id, p_client_ts, true))
      or exists (select 1 from public.notes n where n.workout_id = v_id and n.client_ts > p_client_ts) then
    return 'written_later';
  end if;
  delete from public.notes n where n.workout_id = v_id;
  delete from public.sets s using public.workout_exercises c
    where c.id = s.workout_exercise_id and c.workout_id = v_id;
  delete from public.workout_exercises c where c.workout_id = v_id;
  delete from public.workouts w where w.id = v_id;
  return null;
end;
$$;

