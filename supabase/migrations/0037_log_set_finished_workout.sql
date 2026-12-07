-- 0037: forward-only over 0034 / 0035. A set done in a finished workout is never lost: LogSet
-- is accepted whatever the finish kind and whichever device holds the workout, and moves
-- finished_at to a later done_at, for a set that is there and one brought back from `restore`
-- (decisions/commands.md).

-- workoutForLostSet (0034): null when the lost set's workout is there, running or finished, or
-- a LogSet brought it back; else why not. finished_at moves in apply_log_set.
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
  end if;
  return null;
end;
$$;

-- "✓" (0035): a set done in a finished workout is kept and moves finished_at to its done_at
-- when later, whatever the finish kind and device (finishAfterLog). A set brought back was
-- checked against its workout already.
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
  v_refusal := public.cmd_set_or_restore(p_user_id, p_device_id, p_payload, p_client_ts, true);
  if v_refusal is not null then
    return v_refusal;
  end if;
  select * into s from public.sets where id = (p_payload ->> 'setId')::uuid;
  if s.status = 'done' then
    return 'set_already_done';
  end if;
  v_refusal := case when v_restored then null else public.cmd_set_workout_refusal(p_user_id, s.id) end;
  if v_refusal is not null and v_refusal <> 'workout_finished' then
    return v_refusal;
  end if;
  if s.started_at > (p_payload ->> 'doneAt')::timestamptz then
    return 'set_start_after_done';
  end if;
  perform public.cmd_patch_set(s.id, p_payload || '{"status": "done"}', p_client_ts);
  update public.workouts w
    set finished_at = (p_payload ->> 'doneAt')::timestamptz,
        client_ts = greatest(w.client_ts, p_client_ts)
    from public.workout_exercises c
    where c.id = s.workout_exercise_id and w.id = c.workout_id
      and w.finished_at < (p_payload ->> 'doneAt')::timestamptz;
  return null;
end;
$$;
