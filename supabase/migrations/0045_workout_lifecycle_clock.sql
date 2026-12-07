-- 0045: the workout's lifecycle clock (decisions/commands.md). lifecycle_ts moves only with
-- the start, a finish (manual or auto), a reopen, the close by "Start new" and the reopen by
-- its undo; edits, claims and logged sets never move it. A finish and the undo's reopen
-- compare with it alone (0044 compared the row's client_ts, which edits and claims move).

alter table public.workouts add column lifecycle_ts timestamptz;
update public.workouts set lifecycle_ts = client_ts;
alter table public.workouts alter column lifecycle_ts set not null;

-- StartWorkout (0036): the lifecycle begins.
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
    program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id,
    lifecycle_ts, client_ts)
  values (r.id, p_user_id, r.template_id, r.template_version_id, r.program_round_item_id,
    r.started_at, r.default_rest_sec, r.display_unit, p_device_id, p_client_ts, p_client_ts);
  return null;
end;
$$;

-- closeReplacedWorkout (0040): the close is a lifecycle write.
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
          lifecycle_ts = greatest(lifecycle_ts, p_client_ts),
          client_ts = greatest(client_ts, p_client_ts)
      where id = p_id;
  end if;
end;
$$;

-- FinishWorkout (0044): last write wins on the lifecycle only.
create or replace function public.apply_finish_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.workouts;
  v_finished_at timestamptz;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId,finishedAt,finishKind}') then
    return 'invalid_payload';
  end if;
  v_finished_at := (p_payload ->> 'finishedAt')::timestamptz;
  select * into w from public.workouts
  where id = (p_payload ->> 'workoutId')::uuid and user_id = p_user_id and deleted_at is null;
  if w.id is null then
    return 'workout_not_found';
  elsif w.finished_at is null and w.lifecycle_ts > p_client_ts then
    return 'written_later';
  elsif w.finished_at is not null and not (p_client_ts > w.lifecycle_ts and w.finish_kind = 'auto') then
    return 'workout_finished';
  elsif w.started_at > v_finished_at then
    return 'finish_before_start';
  end if;
  update public.workouts
    set finished_at = greatest(v_finished_at, public.cmd_last_done_at(w.id)),
        finish_kind = p_payload ->> 'finishKind',
        lifecycle_ts = greatest(lifecycle_ts, p_client_ts),
        client_ts = greatest(client_ts, p_client_ts)
    where id = w.id;
  return null;
end;
$$;

-- ReopenWorkout (0016): a lifecycle write.
create or replace function public.apply_reopen_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  w public.workouts;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId}') then
    return 'invalid_payload';
  end if;
  select * into w from public.workouts
    where id = (p_payload ->> 'workoutId')::uuid and user_id = p_user_id and deleted_at is null;
  if not found then
    return 'workout_not_found';
  end if;
  if w.finished_at is null then
    return 'workout_not_finished';
  end if;
  if public.cmd_has_active_workout(p_user_id) then
    return 'active_workout_exists';
  end if;
  update public.workouts
    set finished_at = null, finish_kind = null, lifecycle_ts = greatest(lifecycle_ts, p_client_ts),
        client_ts = greatest(client_ts, p_client_ts)
    where id = w.id;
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
