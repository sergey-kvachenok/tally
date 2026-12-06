-- 0020: apply_commands, the one server entry of the command layer (decisions/offline.md).
-- security definer: command_log has no client write policy (0009), so only this function
-- writes it. The caller is auth.uid(), checked active before anything runs, and passed down
-- to the apply_<kind> functions, which filter every read and write by it. Each command runs
-- in its own subtransaction: a refusal or error rolls back that command only and is logged.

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
