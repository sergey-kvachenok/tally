-- 0047: forward-only over 0046. The undo of "Start new" reopens the old workout only over
-- older lifecycle writes whatever its kind (decisions/commands.md): a restore whose workout a
-- LogSet of another phone brought back and that phone then finished leaves it finished, and
-- still brings back the cards, sets and notes it lacks, so the outcome does not depend on the
-- delivery order.

-- bringBackReplaced (0046).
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
    -- Reopening yields to a later lifecycle write (another phone's finish), whatever the kind;
    -- a restore still brings back the rows the workout lacks.
    update public.workouts
      set finished_at = null, finish_kind = null, active_device_id = p_device_id,
          lifecycle_ts = greatest(lifecycle_ts, p_client_ts),
          client_ts = greatest(client_ts, p_client_ts)
      where id = v_id and lifecycle_ts <= p_client_ts;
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
