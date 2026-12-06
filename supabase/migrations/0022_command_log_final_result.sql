-- 0022: forward-only over 0021 (decisions/offline.md).
-- The command_log row is inserted once, with its final result: Realtime announces the
-- INSERT with insert-time values, so a row inserted as applied and then updated to refused
-- made other phones apply a refused command. Copies of one command id are serialized by a
-- transaction-scoped advisory lock instead of the insert's conflict.

-- One command, atomic on its own:
--   envelope check (invalid_payload, unlogged) → lock the command id → a logged id answers
--   its replay (or command_id_reused) → a device that is not the caller's is
--   device_not_registered (unlogged) → the kind in its own subtransaction (a refusal rolls
--   its writes back) → one log row with the final result. Temporary errors (classes 40, 53,
--   55P03) are raised again so the batch fails and the phone retries; any other error is
--   apply_failed, unlogged, so a resend applies.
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
  if pg_column_size(c) > public.cmd_max_envelope_bytes() or not public.cmd_envelope_loggable(c) then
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

-- The exact pull bound: every row with updated_at (or applied_at) before it is committed.
-- Those clocks are now() of the writing transaction, so the bound is the start of the oldest
-- transaction still running in this database that holds an xid or a snapshot (it may still
-- write rows stamped with its start), or now(). Security definer: the owner (postgres, a
-- member of pg_read_all_stats on Supabase) sees every session's xact_start. The phone reads
-- rows strictly before it. Replaces sync_server_time (0021), which ignored running writers.
create or replace function public.sync_pull_bound()
returns timestamptz
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select least(now(), coalesce(min(a.xact_start), now()))
  from pg_stat_activity a
  where a.pid <> pg_backend_pid()
    and a.datname = current_database()
    and (a.backend_xid is not null or a.backend_xmin is not null);
$$;
revoke all on function public.sync_pull_bound() from public, anon;
grant execute on function public.sync_pull_bound() to authenticated;
drop function public.sync_server_time();

-- Schema helpers of 0001-0002 run only inside migrations (DDL) or as triggers, which need
-- no EXECUTE: no client may call them.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.add_updated_at_trigger(text) from public, anon, authenticated;
revoke all on function public.add_owner_policies(text) from public, anon, authenticated;
revoke all on function public.add_append_only_policies(text) from public, anon, authenticated;
revoke all on function public.add_reference_policies(text) from public, anon, authenticated;
