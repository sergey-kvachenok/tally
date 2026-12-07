-- 0039: forward-only over 0036 / 0038. DiscardWorkout with `replaced` (the undo of "Start
-- new") brings the replaced workout back after the discard (cmd_bring_back_replaced).

-- "Start new" undone (0036): the discard brings back the workout the start replaced.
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
      and (not p_payload ? 'replaced' or public.cmd_replaced_workout_valid(p_payload -> 'replaced'))) then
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
  if p_payload ? 'replaced' then
    v_refusal := public.cmd_replaced_refusal(p_user_id, v_id, p_payload -> 'replaced');
    if v_refusal is not null then
      return v_refusal;
    end if;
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
