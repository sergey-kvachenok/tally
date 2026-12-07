-- 0044: forward-only over 0040 / 0041 / 0042. Last write wins on the workout row for its
-- lifecycle (decisions/commands.md): a finish older than the row's last write is refused
-- (written_later), a newer one finishes an automatically closed workout again; the undo of
-- "Start new" discards the new workout and reopens the old one only when newer than the
-- row's last write (else the reopen is skipped, the undo still applies). A set logged into a
-- finished workout moves finished_at but is not such a write: the row's clock stays. So
-- finish, "Start new" and its undo end alike in any delivery order.

-- FinishWorkout (0040) with last write wins.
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
  elsif w.finished_at is null and w.client_ts > p_client_ts then
    return 'written_later';
  elsif w.finished_at is not null and not (p_client_ts > w.client_ts and w.finish_kind = 'auto') then
    return 'workout_finished';
  elsif w.started_at > v_finished_at then
    return 'finish_before_start';
  end if;
  update public.workouts
    set finished_at = greatest(v_finished_at, public.cmd_last_done_at(w.id)),
        finish_kind = p_payload ->> 'finishKind',
        client_ts = greatest(client_ts, p_client_ts)
    where id = w.id;
  return null;
end;
$$;

-- "✓" (0040): finished_at moves, the row's clock does not.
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
    set finished_at = (p_payload ->> 'doneAt')::timestamptz
    from public.workout_exercises c
    where c.id = s.workout_exercise_id and w.id = c.workout_id
      and w.finished_at < (p_payload ->> 'doneAt')::timestamptz;
  return null;
end;
$$;

-- bringBackReplaced (0042): a reopen only over older writes to the row.
create or replace function public.cmd_bring_back_replaced(
  p_user_id uuid, p_device_id uuid, r jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := (r ->> 'workoutId')::uuid;
  n public.workouts;
  c jsonb;
begin
  if exists (select 1 from public.workouts w where w.id = v_id) then
    -- A reopen yields to a later write on the row (another phone's finish or edit).
    update public.workouts
      set finished_at = null, finish_kind = null, active_device_id = p_device_id,
          client_ts = greatest(client_ts, p_client_ts)
      where id = v_id and (r ->> 'kind' <> 'reopen' or client_ts <= p_client_ts);
  else
    n := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(r -> 'workout'));
    insert into public.workouts (id, user_id, template_id, template_version_id,
      program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id, client_ts)
    values (v_id, p_user_id, n.template_id, n.template_version_id, n.program_round_item_id,
      n.started_at, n.default_rest_sec, n.display_unit, p_device_id, p_client_ts);
  end if;
  if r ->> 'kind' = 'reopen' then
    return;
  end if;
  for c in select e.value from jsonb_array_elements(r -> 'cards') with ordinality e (value, idx)
           order by e.idx loop
    if not exists (select 1 from public.workout_exercises x
                   where x.id = (c ->> 'workoutExerciseId')::uuid) then
      perform public.cmd_insert_card(p_user_id, c - 'sets' - 'note', v_id,
        (select count(*) from public.workout_exercises x where x.workout_id = v_id)::integer,
        public.cmd_live_exercise(p_user_id, (c ->> 'exerciseId')::uuid),
        public.cmd_live_exercise(p_user_id, (c ->> 'replacedFromExerciseId')::uuid), p_client_ts);
    end if;
    perform public.cmd_bring_back_card_rows(p_user_id, v_id, c, p_client_ts);
  end loop;
  insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
  select (x ->> 'noteId')::uuid, p_user_id, v_id, null, x ->> 'text', p_client_ts
  from jsonb_array_elements(r -> 'notes') x
  where not exists (select 1 from public.notes o where o.id = (x ->> 'noteId')::uuid
                    or (o.workout_id = v_id and o.workout_exercise_id is null));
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
