-- 0021: apply_commands hardening (decisions/offline.md), forward-only over 0019/0020.
-- Temporary errors fail the whole batch (the phone retries) instead of becoming permanent
-- refusals; apply_failed is answered but never logged, so a resend applies again; the
-- command_log insert is atomic, so a concurrent copy of a command id answers its replay;
-- clientTs reads exactly like the shared envelope; the stored envelope is capped; the
-- sending device must be one of the caller's (device_not_registered, unlogged, for every
-- kind). sync_server_time() bounds the phone's pull.

-- Functions created from here on are not executable by clients unless a migration grants
-- them explicitly: Postgres grants new functions to PUBLIC (a global default, revoked without
-- a schema) and Supabase to anon and authenticated in public.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- Largest envelope (bytes, pg_column_size) command_log stores; shared envelopes are far smaller.
create or replace function public.cmd_max_envelope_bytes()
returns integer
language sql
immutable
as $$ select 16384 $$;

-- clientTs as z.iso.datetime() of the shared envelope reads it: UTC with Z, seconds and an
-- optional fraction; a finite instant. Anything else is null (invalid_payload, not logged).
create or replace function public.cmd_try_timestamptz(t text)
returns timestamptz
language plpgsql
stable
as $$
declare
  v timestamptz;
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$' then
    return null;
  end if;
  v := t::timestamptz;
  return case when isfinite(v) then v end;
exception when data_exception then
  return null;
end;
$$;

-- The kind's applier in its own subtransaction: a refusal is raised so whatever the command
-- wrote rolls back, data and constraint errors become invalid_payload; anything else escapes.
create or replace function public.cmd_apply_isolated(p_user_id uuid, c jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  v_reason := public.cmd_apply_kind(p_user_id, c);
  if v_reason is not null then
    raise exception using errcode = 'TLREF', message = v_reason;
  end if;
  return null;
exception
  when sqlstate 'TLREF' then return sqlerrm;
  when data_exception or integrity_constraint_violation then return 'invalid_payload';
end;
$$;
revoke all on function public.cmd_apply_isolated(uuid, jsonb) from public, anon, authenticated;

-- One command, atomic on its own. The log row is inserted first (on conflict do nothing):
-- a command id already logged, by an earlier batch or a concurrent one, answers its replay
-- without doing any work. Refusals are raised so the inner subtransaction rolls back what the
-- command wrote, then the row records the refusal; data and constraint errors become
-- invalid_payload. Temporary errors (classes 40, 53, 55P03) are raised again so the batch
-- fails and the phone retries; any other error is apply_failed and rolls the row back too.
-- A device that is not one of the caller's rolls the row back too: device_not_registered, so
-- the phone registers and resends; no foreign device id reaches command_log or ui_events.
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
  begin
    insert into public.command_log (command_id, user_id, device_id, kind, source, priority,
      client_ts, result, payload)
    values ((c ->> 'commandId')::uuid, p_user_id, (c ->> 'deviceId')::uuid, c ->> 'kind',
      c ->> 'source', c ->> 'priority', (c ->> 'clientTs')::timestamptz, 'applied', c)
    on conflict (command_id) do nothing
    returning command_id into v_id;
    if v_id is null then
      return public.cmd_replay_result(p_user_id, c);
    end if;
    if not public.cmd_is_owned('public.devices', (c ->> 'deviceId')::uuid, p_user_id) then
      raise exception using errcode = 'TLDEV', message = 'device_not_registered';
    end if;
    v_reason := public.cmd_apply_isolated(p_user_id, c);
    if v_reason is not null then
      update public.command_log set result = 'refused', refusal_reason = v_reason
        where command_id = v_id;
    end if;
  exception
    when sqlstate 'TLDEV' then return public.cmd_result(c -> 'commandId', 'device_not_registered');
    when transaction_rollback or insufficient_resources or lock_not_available then raise;
    when others then return public.cmd_result(c -> 'commandId', 'apply_failed');
  end;
  return public.cmd_result(c -> 'commandId', v_reason);
end;
$$;

-- The server clock that bounds the phone's pull (updated_at / applied_at <= this), read once
-- per pull, so a bookmark never passes rows the server has not committed yet. Not a cmd_
-- helper: the one function besides apply_commands that clients may call.
create or replace function public.sync_server_time()
returns timestamptz
language sql
stable
as $$ select now() $$;
revoke all on function public.sync_server_time() from public, anon;
grant execute on function public.sync_server_time() to authenticated;
revoke all on function public.cmd_max_envelope_bytes() from public, anon, authenticated;
