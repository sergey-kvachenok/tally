-- 0036: forward-only over 0016 / 0033. "Start new" closes the workout StartWorkout `replaces`
-- if it still runs here (another phone logged in it, so its discard was refused): finished
-- automatically at its last done_at when it has a done set, else deleted like a discard
-- (decisions/commands.md). Without `replaces` a running workout still refuses the start.

-- workoutDeletion: a workout with its notes, sets and cards, children first.
create or replace function public.cmd_delete_workout(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.notes n where n.workout_id = p_id;
  delete from public.sets s using public.workout_exercises c
    where c.id = s.workout_exercise_id and c.workout_id = p_id;
  delete from public.workout_exercises c where c.workout_id = p_id;
  delete from public.workouts w where w.id = p_id;
$$;

-- closeReplacedWorkout: finished (auto) at its last done_at, never before its start; gone
-- when it has no done set.
create or replace function public.cmd_close_replaced_workout(p_id uuid, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last timestamptz;
begin
  select max(s.done_at) into v_last from public.sets s
  join public.workout_exercises c on c.id = s.workout_exercise_id
  where c.workout_id = p_id and s.status = 'done';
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

-- StartWorkout (0016) with `replaces`.
create or replace function public.apply_start_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.workouts;
  v_active uuid;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId,templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}', '{replaces}') then
    return 'invalid_payload';
  end if;
  r := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(p_payload));
  r.id := (p_payload ->> 'workoutId')::uuid;
  if exists (select 1 from public.workouts w where w.id = r.id) then
    return 'workout_exists';
  end if;
  select w.id into v_active from public.workouts w
  where w.user_id = p_user_id and w.finished_at is null and w.deleted_at is null;
  if v_active is not null and v_active is distinct from (p_payload ->> 'replaces')::uuid then
    return 'active_workout_exists';
  end if;
  if not (public.cmd_is_owned('public.templates', r.template_id, p_user_id)
      and public.cmd_is_owned('public.template_versions', r.template_version_id, p_user_id)
      and public.cmd_is_owned('public.program_round_items', r.program_round_item_id, p_user_id)) then
    return 'invalid_payload';
  end if;
  if not public.cmd_is_owned('public.devices', p_device_id, p_user_id) then
    return 'device_not_registered';
  end if;
  if v_active is not null then
    perform public.cmd_close_replaced_workout(v_active, p_client_ts);
  end if;
  insert into public.workouts (id, user_id, template_id, template_version_id,
    program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id, client_ts)
  values (r.id, p_user_id, r.template_id, r.template_version_id, r.program_round_item_id,
    r.started_at, r.default_rest_sec, r.display_unit, p_device_id, p_client_ts);
  return null;
end;
$$;

-- "Start new" (0033): the deletes are cmd_delete_workout's.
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
  perform public.cmd_delete_workout(v_id);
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
