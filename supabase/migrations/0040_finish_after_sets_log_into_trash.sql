-- 0040: forward-only over 0016 / 0036 / 0037. FinishWorkout never ends a workout before a done
-- set (finished_at = greatest(payload, last done_at)), so a finish and a set logged on another
-- phone commute. LogSet writes into a workout in the trash, so the set is there when the
-- workout is restored (decisions/commands.md).

-- lastDoneAtOf: the latest done_at of the workout's done sets, null when none is done.
create or replace function public.cmd_last_done_at(p_workout_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select max(s.done_at) from public.sets s
  join public.workout_exercises c on c.id = s.workout_exercise_id
  where c.workout_id = p_workout_id and s.status = 'done';
$$;

-- findSetWorkout(…, inTrash): the set's card and its workout, which may be in the trash.
create or replace function public.cmd_log_set_workout_refusal(p_user_id uuid, p_set_id uuid)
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
  from public.sets s
  left join public.workout_exercises c on c.id = s.workout_exercise_id and c.user_id = p_user_id
  left join public.workouts w on w.id = c.workout_id and w.user_id = p_user_id
  where s.id = p_set_id;
$$;

-- closeReplacedWorkout (0036) on cmd_last_done_at.
create or replace function public.cmd_close_replaced_workout(p_id uuid, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
begin
  v_last := public.cmd_last_done_at(p_id);
  if v_last is null then
    perform public.cmd_delete_workout(p_id);
  else
    update public.workouts
      set finished_at = greatest(started_at, v_last), finish_kind = 'auto',
          client_ts = greatest(client_ts, p_client_ts)
      where id = p_id;
  end if;
end;
$$;

-- FinishWorkout (0016): never before the last done set.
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
    set finished_at = greatest(v_finished_at, public.cmd_last_done_at(v_id)),
        finish_kind = p_payload ->> 'finishKind',
        client_ts = greatest(client_ts, p_client_ts)
    where id = v_id;
  return null;
end;
$$;

-- workoutForLostSet (0037): a LogSet may restore into a workout in the trash.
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
  elsif w.id is null or w.user_id <> p_user_id or (w.deleted_at is not null and not p_log_set) then
    return 'workout_not_found';
  end if;
  return null;
end;
$$;

-- "✓" (0037): also into a workout in the trash.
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
  v_refusal := case when v_restored then null else public.cmd_log_set_workout_refusal(p_user_id, s.id) end;
  if v_refusal is not null then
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

-- Only apply_commands is callable by clients (0020); repeated for the functions added here.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'apply\_%' or p.proname like 'cmd\_%')
      and p.proname <> 'apply_commands'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
