-- 0043: forward-only over 0021 / 0022. The envelope cap is 64 KiB and is measured as the phone
-- measures it: the UTF-8 bytes of the envelope as jsonb prints (octet_length(c::text)), so a
-- command the phone accepts by size is never refused here (decisions/commands.md).

-- Largest envelope (bytes of its jsonb text) command_log stores; shared MAX_ENVELOPE_BYTES.
create or replace function public.cmd_max_envelope_bytes()
returns integer
language sql
immutable
as $$ select 65536 $$;

-- One command, atomic on its own (0022), with the envelope measured as jsonb text.
create or replace function public.cmd_apply_one(p_user_id uuid, c jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_reason text;
begin
  if octet_length(c::text) > public.cmd_max_envelope_bytes() or not public.cmd_envelope_loggable(c) then
    return public.cmd_result(c -> 'commandId', 'invalid_payload');
  end if;
  v_id := (c ->> 'commandId')::uuid;
  -- Held to the end of the batch: a concurrent copy waits, then sees this row committed.
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  begin
    if exists (select 1 from public.command_log where command_id = v_id) then
      return public.cmd_replay_result(p_user_id, c);
    end if;
    if not public.cmd_is_owned('public.devices', (c ->> 'deviceId')::uuid, p_user_id) then
      return public.cmd_result(c -> 'commandId', 'device_not_registered');
    end if;
    v_reason := public.cmd_apply_isolated(p_user_id, c);
    insert into public.command_log (command_id, user_id, device_id, kind, source, priority,
      client_ts, result, refusal_reason, payload)
    values (v_id, p_user_id, (c ->> 'deviceId')::uuid, c ->> 'kind', c ->> 'source',
      c ->> 'priority', (c ->> 'clientTs')::timestamptz,
      case when v_reason is null then 'applied' else 'refused' end, v_reason, c);
  exception
    when transaction_rollback or insufficient_resources or lock_not_available then raise;
    when others then return public.cmd_result(c -> 'commandId', 'apply_failed');
  end;
  return public.cmd_result(c -> 'commandId', v_reason);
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
