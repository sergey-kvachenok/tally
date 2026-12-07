-- 0035: forward-only over 0031 / 0034. LogSet and EditSet pass their device to the lost-set
-- restore (0034); the restore functions of 0031 without it go.

-- "✓" (0031), passing the device on: a set brought back was checked against its workout.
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
  if v_refusal is not null then
    return v_refusal;
  end if;
  if s.started_at > (p_payload ->> 'doneAt')::timestamptz then
    return 'set_start_after_done';
  end if;
  perform public.cmd_patch_set(s.id, p_payload || '{"status": "done"}', p_client_ts);
  return null;
end;
$$;

-- Fix a set (0031), passing the device on.
create or replace function public.apply_edit_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not (public.cmd_keys_valid(p_payload - 'restore', '{setId,workoutExerciseId}',
            array_remove(public.cmd_set_value_keys(), 'rpe'), 1)
      and (not p_payload ? 'restore' or public.cmd_lost_set_valid(p_payload -> 'restore'))) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_or_restore(p_user_id, p_device_id, p_payload, p_client_ts, false);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid, p_payload - 'restore', p_client_ts);
  return null;
end;
$$;

drop function public.cmd_set_or_restore(uuid, jsonb, timestamptz, boolean);
drop function public.cmd_restore_lost_set(uuid, jsonb, timestamptz, boolean);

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
