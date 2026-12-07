-- 0042: forward-only over 0038 / 0039 / 0041. The undo of "Start new" writes from the compact
-- snapshot of 0041; DiscardWorkout's checks move to cmd_discard_refusal.

-- The pending sets (plans) and the note of one snapshot card the database lacks; the note
-- only when the card has none.
create or replace function public.cmd_bring_back_card_rows(
  p_user_id uuid, p_workout_id uuid, c jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_card uuid := (c ->> 'workoutExerciseId')::uuid;
  s jsonb;
  v_set_no integer;
begin
  for s in select e.value from jsonb_array_elements(c -> 'sets') with ordinality e (value, idx)
           order by e.idx loop
    if not exists (select 1 from public.sets x where x.id = (s ->> 'id')::uuid) then
      v_set_no := (s ->> 'setNo')::integer;
      if exists (select 1 from public.sets x where x.workout_exercise_id = v_card and x.set_no = v_set_no) then
        select max(x.set_no) + 1 into v_set_no from public.sets x where x.workout_exercise_id = v_card;
      end if;
      perform public.cmd_insert_set(p_user_id, s || jsonb_build_object(
        'workoutExerciseId', v_card, 'setNo', v_set_no, 'status', 'pending'), p_client_ts);
    end if;
  end loop;
  if jsonb_typeof(c -> 'note') = 'object'
      and not exists (select 1 from public.notes x
                      where x.id = (c -> 'note' ->> 'noteId')::uuid or x.workout_exercise_id = v_card) then
    insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
    values ((c -> 'note' ->> 'noteId')::uuid, p_user_id, p_workout_id, v_card,
      c -> 'note' ->> 'text', p_client_ts);
  end if;
end;
$$;

-- bringBackReplaced: reopened on this device (reopen, or a restore whose workout is there),
-- else made again from the snapshot; then what a restore has and the database lacks. The
-- caller checked cmd_replaced_refusal.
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
    update public.workouts
      set finished_at = null, finish_kind = null, active_device_id = p_device_id,
          client_ts = greatest(client_ts, p_client_ts)
      where id = v_id;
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

-- DiscardWorkout's checks (0039): the workout runs, has no done set, nothing in it was written
-- later; with `replaced`, that workout can come back.
create or replace function public.cmd_discard_refusal(
  p_user_id uuid, p_id uuid, p_client_ts timestamptz, p_replaced jsonb)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_refusal text := public.cmd_open_workout_refusal(p_user_id, p_id);
begin
  if v_refusal is not null then
    return v_refusal;
  elsif exists (select 1 from public.sets s
                join public.workout_exercises c on c.id = s.workout_exercise_id
                where c.workout_id = p_id and s.status = 'done') then
    return 'workout_has_done_sets';
  elsif exists (select 1 from public.workouts w where w.id = p_id and w.client_ts > p_client_ts)
      or exists (select 1 from public.workout_exercises c
                 where c.workout_id = p_id and public.cmd_card_written_later(c.id, p_client_ts, true))
      or exists (select 1 from public.notes n where n.workout_id = p_id and n.client_ts > p_client_ts) then
    return 'written_later';
  elsif p_replaced is not null then
    return public.cmd_replaced_refusal(p_user_id, p_id, p_replaced);
  end if;
  return null;
end;
$$;

-- The undo of a start (0039): the discard, then the replaced workout back.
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
  if not (public.cmd_keys_valid(p_payload, '{workoutId}', '{replaced}')
      and (not p_payload ? 'replaced' or (public.cmd_replaced_workout_valid(p_payload -> 'replaced')
        and p_payload -> 'replaced' ->> 'workoutId' <> p_payload ->> 'workoutId'))) then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutId')::uuid;
  v_refusal := public.cmd_discard_refusal(p_user_id, v_id, p_client_ts, p_payload -> 'replaced');
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_delete_workout(v_id);
  if p_payload ? 'replaced' then
    perform public.cmd_bring_back_replaced(p_user_id, p_device_id, p_payload -> 'replaced', p_client_ts);
  end if;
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
