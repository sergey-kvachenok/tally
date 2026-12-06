-- 0021: apply_commands hardening (decisions/offline.md), forward-only over 0019/0020.
-- Temporary errors fail the whole batch (the phone retries) instead of becoming permanent
-- refusals; apply_failed is answered but never logged, so a resend applies again.

-- One command, atomic on its own. Refusals are raised so the subtransaction rolls back what
-- the command wrote; data and constraint errors become invalid_payload (logged). Temporary
-- errors (classes 40, 53, 55P03) are raised again so the batch fails and the phone retries;
-- any other error is apply_failed, unlogged.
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
    when transaction_rollback or insufficient_resources or lock_not_available then raise;
    when others then return public.cmd_result(c -> 'commandId', 'apply_failed');
  end;
  insert into public.command_log (command_id, user_id, device_id, kind, source, priority,
    client_ts, result, refusal_reason, payload)
  values ((c ->> 'commandId')::uuid, p_user_id, (c ->> 'deviceId')::uuid, c ->> 'kind',
    c ->> 'source', c ->> 'priority', (c ->> 'clientTs')::timestamptz,
    case when v_reason is null then 'applied' else 'refused' end, v_reason, c);
  return public.cmd_result(c -> 'commandId', v_reason);
end;
$$;
