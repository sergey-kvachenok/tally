-- 0005: the write path (decisions/offline.md, "Server dispatcher", "Refusal mapping", "Devices";
-- decisions/commands.md, "Idempotency", "One user's batches never interleave"): the command log,
-- the answer to a batch and apply_commands, the one entry point clients write state through.

-- What a command did, kept for audit, never state. Its key is the account's: the same command id
-- in another account is another command. A row is inserted once, with its final result (no
-- refusal reason: applied). `envelope` is the command as received, row changes included: the one
-- JSON column of the schema (.claude/rules/supabase.md, "Schema is normalized"). Clients have no
-- privilege on it.
create table public.command_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  command_id uuid not null,
  device_id uuid not null,
  kind text not null,
  source text not null,
  client_ts timestamptz not null,
  envelope jsonb not null,
  refusal_reason text,
  created_at timestamptz not null default public.stored_instant(pg_catalog.now()),
  constraint command_log_pkey primary key (user_id, command_id),
  constraint command_log_device_fkey
    foreign key (device_id, user_id) references public.devices (id, user_id)
);
alter table public.command_log enable row level security;
revoke all on table public.command_log from public, anon, authenticated;

-- The refusal codes, one outcome and the answer, from the shared wire contract
-- (supabase/schema/command-answer.ts).
-- generated:begin command_answer (generated; never edit by hand)
create function public.cmd_refusal(reason_key text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  case reason_key
    when 'InvalidPayload' then return 'invalid_payload';
    when 'CommandIdReused' then return 'command_id_reused';
    when 'DeviceNotRegistered' then return 'device_not_registered';
    when 'ApplyFailed' then return 'apply_failed';
  end case;
end;
$$;
revoke all on function public.cmd_refusal(text) from public, anon, authenticated;
create function public.cmd_outcome(answer_index integer, command_id text, refusal_reason text, duplicate boolean)
returns jsonb
language sql
immutable
set search_path = ''
return pg_catalog.jsonb_build_object(
  'index', answer_index,
  'commandId', command_id,
  'result', case when refusal_reason is null then 'applied' else 'refused' end,
  'refusalReason', refusal_reason,
  'duplicate', duplicate
);
revoke all on function public.cmd_outcome(integer, text, text, boolean) from public, anon, authenticated;
create function public.cmd_answer(outcomes jsonb)
returns jsonb
language sql
immutable
set search_path = ''
return pg_catalog.jsonb_build_object('results', outcomes);
revoke all on function public.cmd_answer(jsonb) from public, anon, authenticated;
-- generated:end command_answer

-- The largest command the log keeps: bytes of the canonical text of one sent command, row changes
-- included (decisions/commands.md, "Envelope"). The server's alone: the phone keeps no copy.
create function public.cmd_max_envelope_bytes()
returns integer
language sql
immutable
set search_path = ''
return 65536;
revoke all on function public.cmd_max_envelope_bytes() from public, anon, authenticated;

-- The lock of an account: every client entry point takes it first, so one account's calls never
-- interleave and a resend waits for its original, then reads the log (decisions/commands.md,
-- "One user's batches never interleave"). The key is a 64-bit hash of a namespaced text: a
-- collision with another account only makes one call wait for the other.
create function public.cmd_account_lock_key(account uuid)
returns bigint
language sql
immutable
set search_path = ''
return pg_catalog.hashtextextended('tally.account:' || account::text, 0);
revoke all on function public.cmd_account_lock_key(uuid) from public, anon, authenticated;

create function public.cmd_lock_account(account uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(public.cmd_account_lock_key(account));
end;
$$;
revoke all on function public.cmd_lock_account(uuid) from public, anon, authenticated;

-- Where a sent command goes in its batch: its clientTs, when it is an object within the size cap
-- (measured before any key is read) whose clientTs is admissible; none otherwise.
create function public.cmd_sort_key(sent jsonb)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if pg_catalog.octet_length(sent::text) > public.cmd_max_envelope_bytes()
    or pg_catalog.jsonb_typeof(sent) is distinct from 'object' then
    return null;
  end if;
  return public.cmd_try_timestamptz((pg_catalog.jsonb_populate_record(
    null::public.cmd_envelope, public.cmd_wire_rekey('cmd_envelope', sent))).client_ts);
end;
$$;
revoke all on function public.cmd_sort_key(jsonb) from public, anon, authenticated;

-- A sent command's fields read for the log and the answer: its known keys only, values as sent.
create function public.cmd_envelope_of(sent jsonb)
returns public.cmd_envelope
language sql
stable
set search_path = ''
return pg_catalog.jsonb_populate_record(
  null::public.cmd_envelope, public.cmd_wire_rekey('cmd_envelope', sent));
revoke all on function public.cmd_envelope_of(jsonb) from public, anon, authenticated;

-- Whether the log can hold a sent command: every scalar field of the envelope present, of its
-- JSON type and form (ids that are uuids, kind and source strings, an admissible clientTs).
create function public.cmd_loggable(sent jsonb)
returns boolean
language sql
stable
set search_path = ''
return not exists (
  select 1 from public.cmd_wire_fields() f
  where f.object = 'cmd_envelope' and f.json_type not in ('object', 'array')
    and not exists (
      select 1 from public.cmd_wire_check('cmd_envelope', sent) c where c.field = f.field and c.valid
    )
);
revoke all on function public.cmd_loggable(jsonb) from public, anon, authenticated;

-- The one entry point clients write state through (security definer; the caller is auth.uid()).
-- The commands run in clientTs order, then position; a command with no usable order (not an
-- object, over the size cap, an inadmissible clientTs) goes first and stops the batch before
-- anything applies. For each command reached, in this order (decisions/offline.md, "Server
-- dispatcher"): a field the log cannot hold refuses it unlogged; an unregistered device refuses it
-- unlogged; a logged id answers from the log (same kind and payload: the stored result, a
-- duplicate, whatever its row changes; else command_id_reused, unlogged); then its content is
-- checked and applied in a subtransaction: applied, or refused invalid_payload (SQLSTATE classes 22
-- and 23) and logged. A temporary failure (classes 40 and 53, 55P03) fails the whole call; any
-- other is apply_failed, unlogged. The batch stops at the first command not applied; one call is
-- one transaction, so state and log commit together. Raised errors carry a fixed message only.
create function public.apply_commands(commands jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := auth.uid();
  item record;
  sent public.cmd_envelope;
  answer_id text;
  logged public.command_log;
  refusal text;
  failed boolean;
  outcomes jsonb := '[]'::jsonb;
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'apply_commands needs a signed-in caller';
  end if;
  if commands is null or pg_catalog.jsonb_typeof(commands) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'apply_commands needs an array of commands';
  end if;
  perform public.cmd_lock_account(caller);
  for item in
    select e.value as raw, (e.ordinality - 1)::integer as position,
      public.cmd_sort_key(e.value) as sort_key
    from pg_catalog.jsonb_array_elements(commands) with ordinality as e
    order by sort_key nulls first, position
  loop
    if item.sort_key is null then
      outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
        item.position, null, public.cmd_refusal('InvalidPayload'), false));
      exit;
    end if;
    sent := public.cmd_envelope_of(item.raw);
    answer_id := case when public.cmd_is_uuid(sent.command_id) then sent.command_id end;
    if not public.cmd_loggable(item.raw) then
      outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('InvalidPayload'), false));
      exit;
    end if;
    if not exists (
      select 1 from public.devices d where d.id = sent.device_id::uuid and d.user_id = caller
    ) then
      outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('DeviceNotRegistered'), false));
      exit;
    end if;
    select * into logged from public.command_log l
    where l.user_id = caller and l.command_id = sent.command_id::uuid;
    if found then
      if logged.kind = sent.kind
        and (public.cmd_envelope_of(logged.envelope)).payload is not distinct from sent.payload then
        outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
          item.position, answer_id, logged.refusal_reason, true));
        exit when logged.refusal_reason is not null;
        continue;
      end if;
      outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('CommandIdReused'), false));
      exit;
    end if;
    refusal := null;
    failed := false;
    begin
      perform public.cmd_wire_columns('cmd_envelope', item.raw, true);
      perform public.apply_row_changes(caller, item.sort_key, sent.changes);
    exception when others then
      if left(sqlstate, 2) in ('40', '53') or sqlstate = '55P03' then
        raise exception using errcode = sqlstate, message = 'apply_commands: a temporary failure';
      end if;
      if left(sqlstate, 2) in ('22', '23') then
        refusal := public.cmd_refusal('InvalidPayload');
      else
        failed := true;
      end if;
    end;
    if failed then
      outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('ApplyFailed'), false));
      exit;
    end if;
    insert into public.command_log
      (user_id, command_id, device_id, kind, source, client_ts, envelope, refusal_reason)
    values (caller, sent.command_id::uuid, sent.device_id::uuid, sent.kind, sent.source,
      item.sort_key, item.raw, refusal);
    outcomes := outcomes || pg_catalog.jsonb_build_array(public.cmd_outcome(
      item.position, answer_id, refusal, false));
    exit when refusal is not null;
  end loop;
  return public.cmd_answer(outcomes);
exception when others then
  raise exception using errcode = sqlstate, message = 'apply_commands failed';
end;
$$;
revoke all on function public.apply_commands(jsonb) from public, anon, authenticated;
grant execute on function public.apply_commands(jsonb) to authenticated;
