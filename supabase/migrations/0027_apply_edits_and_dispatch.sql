-- 0027: apply_<kind> for EditWorkout and UpsertExercise (contract in 0016), and the dispatcher
-- of 0019 over every kind implemented in S3. SetDraft and ActivateRow are local: they never
-- reach the server and have no SQL applier (packages/shared COMMAND_SPECS local).

-- kg/lb toggle and history times: only the given fields change; a running workout has no
-- finish to move, and the finish never comes before the start.
create or replace function public.apply_edit_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  p jsonb := p_payload;
  w public.workouts;
  r public.workouts;
begin
  if not public.cmd_keys_valid(p, '{workoutId}', '{startedAt,finishedAt,displayUnit}', 1)
      or (p ? 'finishedAt' and jsonb_typeof(p -> 'finishedAt') <> 'string') then
    return 'invalid_payload';
  end if;
  select * into w from public.workouts
  where id = (p ->> 'workoutId')::uuid and user_id = p_user_id and deleted_at is null;
  if w.id is null then
    return 'workout_not_found';
  end if;
  if p ? 'finishedAt' and w.finished_at is null then
    return 'workout_not_finished';
  end if;
  r := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(p));
  if not p ? 'startedAt' then r.started_at := w.started_at; end if;
  if not p ? 'finishedAt' then r.finished_at := w.finished_at; end if;
  if not p ? 'displayUnit' then r.display_unit := w.display_unit; end if;
  if r.finished_at is not null and r.started_at > r.finished_at then
    return 'finish_before_start';
  end if;
  update public.workouts set started_at = r.started_at, finished_at = r.finished_at,
    display_unit = r.display_unit, client_ts = greatest(client_ts, p_client_ts)
  where id = w.id;
  return null;
end;
$$;

-- Create an exercise or replace its editable fields; the catalog link never changes and a
-- catalog exercise has one library row. An unknown catalog id fails its foreign key.
create or replace function public.apply_upsert_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.user_exercises;
  e public.user_exercises;
begin
  if not public.cmd_keys_valid(p_payload, '{exerciseId,catalogId,name,type,equipment,stepKg,stepLb,displayUnit,perSide,progressionEnabled,description}') then
    return 'invalid_payload';
  end if;
  perform public.cmd_check_scale(p_payload, '{stepKg,stepLb}', 2);
  r := jsonb_populate_record(null::public.user_exercises, public.cmd_snake_keys(p_payload));
  r.id := (p_payload ->> 'exerciseId')::uuid;
  select * into e from public.user_exercises where id = r.id and user_id = p_user_id;
  if e.id is not null then
    if e.catalog_id is distinct from r.catalog_id then
      return 'exercise_catalog_changed';
    end if;
    update public.user_exercises set name = r.name, type = r.type, equipment = r.equipment,
      step_kg = r.step_kg, step_lb = r.step_lb, display_unit = r.display_unit,
      per_side = r.per_side, progression_enabled = r.progression_enabled,
      description = r.description, client_ts = greatest(client_ts, p_client_ts)
    where id = r.id;
    return null;
  end if;
  if r.catalog_id is not null and exists (select 1 from public.user_exercises x
      where x.user_id = p_user_id and x.catalog_id = r.catalog_id) then
    return 'exercise_catalog_taken';
  end if;
  insert into public.user_exercises (id, user_id, catalog_id, name, type, equipment, step_kg,
    step_lb, display_unit, per_side, progression_enabled, description, client_ts)
  values (r.id, p_user_id, r.catalog_id, r.name, r.type, r.equipment, r.step_kg, r.step_lb,
    r.display_unit, r.per_side, r.progression_enabled, r.description, p_client_ts);
  return null;
end;
$$;

-- The kinds with a SQL applier: IMPLEMENTED_KINDS of packages/shared minus the local ones
-- (asserted equal by tests).
create or replace function public.cmd_implemented_kinds()
returns text[]
language sql
immutable
as $$
  select '{StartWorkout,DiscardWorkout,ClaimWorkout,FinishWorkout,ReopenWorkout,LogSet,UnlogSet,EditSet,StartSet,AddSet,DeleteSet,RestoreSet,LogUiEvent,UpdateSettings,EditWorkout,SetSetType,SetRpe,MarkSetsNotDone,MarkSetsPending,AddExercise,RemoveExercise,ReplaceExercise,SkipExercise,UnskipExercise,ReorderExercise,AddNote,EditNote,DeleteNote,UpsertExercise}'::text[];
$$;

-- narrowCommand + APPLIERS: unknown kind first, then the strict envelope, then the kind.
create or replace function public.cmd_apply_kind(p_user_id uuid, c jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  d uuid := (c ->> 'deviceId')::uuid;
  t timestamptz := (c ->> 'clientTs')::timestamptz;
  p jsonb := c -> 'payload';
begin
  if not (c ->> 'kind') = any (public.cmd_implemented_kinds()) then
    return 'kind_not_implemented';
  end if;
  if not public.cmd_keys_valid(c, '{commandId,kind,clientTs,deviceId,source,priority,payload}') then
    return 'invalid_payload';
  end if;
  return case c ->> 'kind'
    when 'StartWorkout' then public.apply_start_workout(p_user_id, d, t, p)
    when 'DiscardWorkout' then public.apply_discard_workout(p_user_id, d, t, p)
    when 'ClaimWorkout' then public.apply_claim_workout(p_user_id, d, t, p)
    when 'FinishWorkout' then public.apply_finish_workout(p_user_id, d, t, p)
    when 'ReopenWorkout' then public.apply_reopen_workout(p_user_id, d, t, p)
    when 'EditWorkout' then public.apply_edit_workout(p_user_id, d, t, p)
    when 'LogSet' then public.apply_log_set(p_user_id, d, t, p)
    when 'UnlogSet' then public.apply_unlog_set(p_user_id, d, t, p)
    when 'EditSet' then public.apply_edit_set(p_user_id, d, t, p)
    when 'StartSet' then public.apply_start_set(p_user_id, d, t, p)
    when 'AddSet' then public.apply_add_set(p_user_id, d, t, p)
    when 'DeleteSet' then public.apply_delete_set(p_user_id, d, t, p)
    when 'RestoreSet' then public.apply_restore_set(p_user_id, d, t, p)
    when 'SetSetType' then public.apply_set_set_type(p_user_id, d, t, p)
    when 'SetRpe' then public.apply_set_rpe(p_user_id, d, t, p)
    when 'MarkSetsNotDone' then public.apply_mark_sets_not_done(p_user_id, d, t, p)
    when 'MarkSetsPending' then public.apply_mark_sets_pending(p_user_id, d, t, p)
    when 'AddExercise' then public.apply_add_exercise(p_user_id, d, t, p)
    when 'RemoveExercise' then public.apply_remove_exercise(p_user_id, d, t, p)
    when 'ReplaceExercise' then public.apply_replace_exercise(p_user_id, d, t, p)
    when 'SkipExercise' then public.apply_skip_exercise(p_user_id, d, t, p)
    when 'UnskipExercise' then public.apply_unskip_exercise(p_user_id, d, t, p)
    when 'ReorderExercise' then public.apply_reorder_exercise(p_user_id, d, t, p)
    when 'AddNote' then public.apply_add_note(p_user_id, d, t, p)
    when 'EditNote' then public.apply_edit_note(p_user_id, d, t, p)
    when 'DeleteNote' then public.apply_delete_note(p_user_id, d, t, p)
    when 'UpsertExercise' then public.apply_upsert_exercise(p_user_id, d, t, p)
    when 'LogUiEvent' then public.apply_log_ui_event(p_user_id, d, t, p)
    when 'UpdateSettings' then public.apply_update_settings(p_user_id, d, t, p)
    else 'kind_not_implemented'
  end;
end;
$$;

-- Only apply_commands is callable by clients (0020); repeated for the functions added since.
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
