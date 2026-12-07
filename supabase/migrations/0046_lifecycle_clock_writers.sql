-- 0046: forward-only over 0040 / 0044 / 0045. The workout rows a LogSet and the undo of
-- "Start new" write carry lifecycle_ts: a workout made again by a LogSet began its lifecycle
-- when it started, the undo's reopen and make-again are lifecycle writes and its reopen
-- compares with lifecycle_ts; a set that moves finished_at is an ordinary row write (client_ts).

-- workoutForLostSet (0040).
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
      display_unit, active_device_id, lifecycle_ts, client_ts)
    values (v_id, p_user_id, n.template_id, n.template_version_id, n.program_round_item_id,
      n.started_at, v_done_at, 'auto', n.default_rest_sec, n.display_unit, p_device_id,
      n.started_at, p_client_ts);
    return null;
  elsif w.id is null or w.user_id <> p_user_id or (w.deleted_at is not null and not p_log_set) then
    return 'workout_not_found';
  end if;
  return null;
end;
$$;

-- "✓" (0044): moving finished_at is a row write, not a lifecycle one.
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

-- bringBackReplaced (0044) on lifecycle_ts.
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
    -- A reopen yields to a later lifecycle write (another phone's finish).
    update public.workouts
      set finished_at = null, finish_kind = null, active_device_id = p_device_id,
          lifecycle_ts = greatest(lifecycle_ts, p_client_ts),
          client_ts = greatest(client_ts, p_client_ts)
      where id = v_id and (r ->> 'kind' <> 'reopen' or lifecycle_ts <= p_client_ts);
  else
    n := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(r -> 'workout'));
    insert into public.workouts (id, user_id, template_id, template_version_id,
      program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id,
      lifecycle_ts, client_ts)
    values (v_id, p_user_id, n.template_id, n.template_version_id, n.program_round_item_id,
      n.started_at, n.default_rest_sec, n.display_unit, p_device_id, p_client_ts, p_client_ts);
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
