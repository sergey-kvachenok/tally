-- 0019: apply_commands, the one server entry of the command layer (decisions/offline.md).
-- security definer: command_log has no client write policy (0009), so only this function
-- writes it. The caller is auth.uid(), checked active before anything runs, and passed down
-- to the apply_<kind> functions, which filter every read and write by it. Each command runs
-- in its own subtransaction: a refusal or error rolls back that command only and is logged.

-- Batch cap; the Edge Function refuses larger bodies with the same number
-- (functions/apply_commands/constants.ts, asserted equal by tests/apply-commands.test.ts).
create or replace function public.cmd_max_batch()
returns integer
language sql
immutable
as $$ select 500 $$;

-- The kinds with a SQL applier: IMPLEMENTED_KINDS of packages/shared (asserted equal by tests).
create or replace function public.cmd_implemented_kinds()
returns text[]
language sql
immutable
as $$
  select '{StartWorkout,DiscardWorkout,ClaimWorkout,FinishWorkout,ReopenWorkout,LogSet,UnlogSet,EditSet,StartSet,AddSet,DeleteSet,RestoreSet,LogUiEvent,UpdateSettings}'::text[];
$$;

create or replace function public.cmd_try_uuid(t text)
returns uuid
language plpgsql
immutable
as $$
begin
  return t::uuid;
exception when data_exception then
  return null;
end;
$$;

create or replace function public.cmd_try_timestamptz(t text)
returns timestamptz
language plpgsql
stable
as $$
begin
  return t::timestamptz;
exception when data_exception then
  return null;
end;
$$;

-- An envelope command_log can hold: without it a command is refused and not logged.
create or replace function public.cmd_envelope_loggable(c jsonb)
returns boolean
language sql
stable
as $$
  select jsonb_typeof(c) = 'object'
    and public.cmd_try_uuid(c ->> 'commandId') is not null
    and public.cmd_try_uuid(c ->> 'deviceId') is not null
    and public.cmd_try_timestamptz(c ->> 'clientTs') is not null
    and jsonb_typeof(c -> 'kind') = 'string'
    and char_length(c ->> 'kind') between 1 and 60
    and coalesce(c ->> 'source' in ('ui', 'notification', 'voice'), false)
    and coalesce(c ->> 'priority' in ('normal', 'low'), false)
    and jsonb_typeof(c -> 'payload') = 'object';
$$;

-- One result entry; refusalReason and duplicate appear only when they apply.
create or replace function public.cmd_result(
  p_command_id jsonb, p_refusal text, p_duplicate boolean default false)
returns jsonb
language sql
immutable
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'commandId', p_command_id,
    'result', case when p_refusal is null then 'applied' else 'refused' end,
    'refusalReason', p_refusal,
    'duplicate', case when p_duplicate then true end));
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
    when 'LogSet' then public.apply_log_set(p_user_id, d, t, p)
    when 'UnlogSet' then public.apply_unlog_set(p_user_id, d, t, p)
    when 'EditSet' then public.apply_edit_set(p_user_id, d, t, p)
    when 'StartSet' then public.apply_start_set(p_user_id, d, t, p)
    when 'AddSet' then public.apply_add_set(p_user_id, d, t, p)
    when 'DeleteSet' then public.apply_delete_set(p_user_id, d, t, p)
    when 'RestoreSet' then public.apply_restore_set(p_user_id, d, t, p)
    when 'LogUiEvent' then public.apply_log_ui_event(p_user_id, d, t, p)
    when 'UpdateSettings' then public.apply_update_settings(p_user_id, d, t, p)
    else 'kind_not_implemented'
  end;
end;
$$;

-- A command id already in the log: the same user, kind and payload is a replay (its stored
-- result, nothing changes); anything else reuses the id and is refused without a log row.
create or replace function public.cmd_replay_result(p_user_id uuid, c jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when l.user_id = p_user_id and l.kind = c ->> 'kind' and l.payload -> 'payload' = c -> 'payload'
      then public.cmd_result(c -> 'commandId', l.refusal_reason, true)
    else public.cmd_result(c -> 'commandId', 'command_id_reused')
  end
  from public.command_log l
  where l.command_id = (c ->> 'commandId')::uuid;
$$;

-- One command, atomic on its own. Refusals are raised so the subtransaction rolls back
-- whatever the command wrote; data and constraint errors become invalid_payload; anything
-- else apply_failed, so one command never stops the batch.
create or replace function public.cmd_apply_one(p_user_id uuid, c jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if not public.cmd_envelope_loggable(c) then
    return public.cmd_result(c -> 'commandId', 'invalid_payload');
  end if;
  if exists (select 1 from public.command_log where command_id = (c ->> 'commandId')::uuid) then
    return public.cmd_replay_result(p_user_id, c);
  end if;
  begin
    v_reason := public.cmd_apply_kind(p_user_id, c);
    if v_reason is not null then
      raise exception using errcode = 'TLREF', message = v_reason;
    end if;
  exception
    when sqlstate 'TLREF' then v_reason := sqlerrm;
    when data_exception or integrity_constraint_violation then v_reason := 'invalid_payload';
    when others then v_reason := 'apply_failed';
  end;
  insert into public.command_log (command_id, user_id, device_id, kind, source, priority,
    client_ts, result, refusal_reason, payload)
  values ((c ->> 'commandId')::uuid, p_user_id, (c ->> 'deviceId')::uuid, c ->> 'kind',
    c ->> 'source', c ->> 'priority', (c ->> 'clientTs')::timestamptz,
    case when v_reason is null then 'applied' else 'refused' end, v_reason, c);
  return public.cmd_result(c -> 'commandId', v_reason);
end;
$$;

-- The batch: { "results": [ { commandId, result, refusalReason?, duplicate? } ] } in the
-- order applied (clientTs, then position in the batch; unreadable clientTs first).
create or replace function public.apply_commands(p_commands jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_results jsonb := '[]';
  c jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'insufficient_privilege', message = 'not_authenticated';
  end if;
  if not public.is_active_user(v_user_id) then
    raise exception using errcode = 'insufficient_privilege', message = 'user_not_active';
  end if;
  if jsonb_typeof(p_commands) is distinct from 'array' then
    raise exception using errcode = 'invalid_parameter_value', message = 'invalid_batch';
  end if;
  if jsonb_array_length(p_commands) > public.cmd_max_batch() then
    raise exception using errcode = 'invalid_parameter_value', message = 'batch_too_large';
  end if;
  for c in
    select e.value from jsonb_array_elements(p_commands) with ordinality e (value, idx)
    order by public.cmd_try_timestamptz(e.value ->> 'clientTs') nulls first, e.idx
  loop
    v_results := v_results || jsonb_build_array(public.cmd_apply_one(v_user_id, c));
  end loop;
  return jsonb_build_object('results', v_results);
end;
$$;

-- Only apply_commands is callable by clients; the helpers and apply_<kind> run inside it.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'apply\_%' or p.proname like 'cmd\_%')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
grant execute on function public.apply_commands(jsonb) to authenticated;

-- Other devices follow the user's log through Realtime (filter device_id <> own). The
-- publication exists on Supabase only; elsewhere (tests) there is nothing to add to.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.command_log;
  end if;
end;
$$;
