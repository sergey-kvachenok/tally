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

-- The refusal codes, one outcome, the answer, the registration's answer and the code it refuses
-- its arguments with, from the shared wire contract (supabase/schema/command-answer.ts).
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
create function public.cmd_register_answer(is_open boolean)
returns jsonb
language sql
immutable
set search_path = ''
return pg_catalog.jsonb_build_object('open', is_open);
revoke all on function public.cmd_register_answer(boolean) from public, anon, authenticated;
create function public.cmd_registration_refused()
returns text
language sql
immutable
set search_path = ''
return '22023';
revoke all on function public.cmd_registration_refused() from public, anon, authenticated;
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

-- Whether any key of a sent command may be read: it is an object within the size cap, measured
-- before any key is read. Its order and the id its answer echoes are read only from such a one.
create function public.cmd_inspectable(sent jsonb)
returns boolean
language sql
immutable
set search_path = ''
return coalesce(pg_catalog.octet_length(sent::text) <= public.cmd_max_envelope_bytes()
  and pg_catalog.jsonb_typeof(sent) = 'object', false);
revoke all on function public.cmd_inspectable(jsonb) from public, anon, authenticated;

-- Where a sent command goes in its batch: its clientTs, read raw and alone, when the command is
-- inspectable and its clientTs is a JSON string of the admissible spelling; none otherwise.
create function public.cmd_sort_key(sent jsonb)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.cmd_inspectable(sent) then
    return null;
  end if;
  return public.cmd_try_timestamptz(
    public.cmd_json_text(sent -> public.cmd_wire_key('cmd_envelope', 'client_ts')));
end;
$$;
revoke all on function public.cmd_sort_key(jsonb) from public, anon, authenticated;

-- The command id an answer echoes: the text the command carried, when the command is inspectable
-- and its id is a JSON string, whatever that text is; none otherwise (not read).
create function public.cmd_answer_id(sent jsonb)
returns text
language plpgsql
stable
set search_path = ''
as $$
begin
  if not public.cmd_inspectable(sent) then
    return null;
  end if;
  return public.cmd_json_text(sent -> public.cmd_wire_key('cmd_envelope', 'command_id'));
end;
$$;
revoke all on function public.cmd_answer_id(jsonb) from public, anon, authenticated;

-- A sent command's known fields, `changes` included, as the raw JSON values it carried, re-keyed
-- to the attributes of the generated record type. It reads and validates nothing: nothing is
-- converted, and each field is checked by whoever reads it, before it is read (cmd_loggable for
-- the fields of the device and log lookup, cmd_wire_columns and apply_row_changes for the rest).
-- The record holds a JSON null as SQL NULL, so a comparison that must tell an absent key from a
-- null one reads the raw object (cmd_same_identity).
create function public.cmd_envelope_of(sent jsonb)
returns public.cmd_envelope
language sql
stable
set search_path = ''
return pg_catalog.jsonb_populate_record(
  null::public.cmd_envelope, public.cmd_wire_rekey('cmd_envelope', sent));
revoke all on function public.cmd_envelope_of(jsonb) from public, anon, authenticated;

-- Whether a logged command and a sent one are the same command (decisions/commands.md,
-- "Idempotency"): the same kind and payload, compared raw, an absent payload apart from a null one;
-- their row changes are never compared.
create function public.cmd_same_identity(logged jsonb, sent jsonb)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  kind_key constant text := public.cmd_wire_key('cmd_envelope', 'kind');
  payload_key constant text := public.cmd_wire_key('cmd_envelope', 'payload');
begin
  return (logged -> kind_key) is not distinct from (sent -> kind_key)
    and (logged -> payload_key) is not distinct from (sent -> payload_key);
end;
$$;
revoke all on function public.cmd_same_identity(jsonb, jsonb) from public, anon, authenticated;

-- Whether the log can hold a sent command: every field of the envelope that the log keeps in a
-- column of its own (read from the catalog) present, of its JSON type and form, checked raw.
create function public.cmd_loggable(sent jsonb)
returns boolean
language sql
stable
set search_path = ''
return not exists (
  select 1
  from public.cmd_wire_form('cmd_envelope', sent) as f
  join pg_catalog.pg_attribute a
    on a.attrelid = 'public.command_log'::regclass and a.attname = f.column_name
      and not a.attisdropped
  where not exists (
    select 1 from public.cmd_wire_check('cmd_envelope', sent) c where c.field = f.field and c.valid
  )
);
revoke all on function public.cmd_loggable(jsonb) from public, anon, authenticated;

-- Whether a failure is temporary, so the whole call fails and the phone retries it: SQLSTATE
-- classes 40 and 53, and 55P03 (decisions/offline.md, "Refusal mapping").
create function public.cmd_is_temporary_failure(state text)
returns boolean
language sql
immutable
set search_path = ''
return pg_catalog.left(state, 2) in ('40', '53') or state = '55P03';
revoke all on function public.cmd_is_temporary_failure(text) from public, anon, authenticated;

-- Whether a failure is a refusal of the client's data (casts, checks, keys), so what it sent is
-- refused, not failed: SQLSTATE classes 22 and 23 (decisions/offline.md, "Refusal mapping").
create function public.cmd_is_data_refusal(state text)
returns boolean
language sql
immutable
set search_path = ''
return pg_catalog.left(state, 2) in ('22', '23');
revoke all on function public.cmd_is_data_refusal(text) from public, anon, authenticated;

-- The one entry point clients write state through (security definer; the caller is auth.uid()).
-- It takes the account's lock first, before it reads its argument. The commands run in clientTs
-- order, then position; a command with no usable order (not an object, over the size cap, an
-- inadmissible clientTs) goes first and stops the batch before anything applies. For each command
-- reached, in this order (decisions/offline.md, "Server dispatcher"): a field the log cannot hold
-- refuses it unlogged; an unregistered device refuses it unlogged; a logged id answers from the log
-- (same kind and payload: the stored result, a duplicate, whatever its row changes; else
-- command_id_reused, unlogged); then its content is checked and applied and its log row inserted,
-- in two rollback boundaries (below): applied, its writes and its log row kept together; or
-- refused invalid_payload (cmd_is_data_refusal), its writes undone before its log row is inserted.
-- A temporary failure (cmd_is_temporary_failure) fails the whole call; any other, the insert of its
-- log row included, is apply_failed, unlogged, the command's writes undone and the commands before
-- it kept. The batch stops at the first command not applied; one call is
-- one transaction, so state and log commit together. Raised errors carry a fixed message only.
-- The envelope is projected raw (cmd_envelope_of validates nothing): the device and log lookup
-- read only the fields cmd_loggable checked, and `changes` is read only after the log misses.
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
  outcomes jsonb[] := '{}';
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'apply_commands needs a signed-in caller';
  end if;
  perform public.cmd_lock_account(caller);
  if commands is null or pg_catalog.jsonb_typeof(commands) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'apply_commands needs an array of commands';
  end if;
  for item in
    select e.value as raw, (e.ordinality - 1)::integer as position,
      public.cmd_sort_key(e.value) as sort_key
    from pg_catalog.jsonb_array_elements(commands) with ordinality as e
    order by sort_key nulls first, position
  loop
    answer_id := public.cmd_answer_id(item.raw);
    if item.sort_key is null or not public.cmd_loggable(item.raw) then
      outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('InvalidPayload'), false));
      exit;
    end if;
    sent := public.cmd_envelope_of(item.raw);
    if not exists (
      select 1 from public.devices d
      where d.id = (sent.device_id #>> '{}')::uuid and d.user_id = caller
    ) then
      outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('DeviceNotRegistered'), false));
      exit;
    end if;
    select * into logged from public.command_log l
    where l.user_id = caller and l.command_id = (sent.command_id #>> '{}')::uuid;
    if found then
      if public.cmd_same_identity(logged.envelope, item.raw) then
        outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
          item.position, answer_id, logged.refusal_reason, true));
        exit when logged.refusal_reason is not null;
        continue;
      end if;
      outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('CommandIdReused'), false));
      exit;
    end if;
    refusal := null;
    failed := false;
    -- The two rollback boundaries of decisions/offline.md, "Server dispatcher". The inner one
    -- holds the content's writes and undoes them when its data is refused (cmd_is_data_refusal),
    -- so the refusal's log row is inserted after they are gone; every other failure passes
    -- through it. The outer one holds the content's writes and the log row, and undoes both
    -- together when anything else fails, that insert included, keeping the commands before it.
    begin
      begin
        perform public.cmd_wire_columns('cmd_envelope', item.raw, true);
        perform public.apply_row_changes(caller, item.sort_key, sent.changes);
      exception when others then
        if not public.cmd_is_data_refusal(sqlstate) then
          raise;
        end if;
        refusal := public.cmd_refusal('InvalidPayload');
      end;
      insert into public.command_log
        (user_id, command_id, device_id, kind, source, client_ts, envelope, refusal_reason)
      values (caller, (sent.command_id #>> '{}')::uuid, (sent.device_id #>> '{}')::uuid,
        sent.kind #>> '{}', sent.source #>> '{}', item.sort_key, item.raw, refusal);
    exception when others then
      if public.cmd_is_temporary_failure(sqlstate) then
        raise;
      end if;
      failed := true;
    end;
    if failed then
      outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
        item.position, answer_id, public.cmd_refusal('ApplyFailed'), false));
      exit;
    end if;
    outcomes := pg_catalog.array_append(outcomes, public.cmd_outcome(
      item.position, answer_id, refusal, false));
    exit when refusal is not null;
  end loop;
  return public.cmd_answer(pg_catalog.to_jsonb(outcomes));
exception when others then
  raise exception using errcode = sqlstate, message = 'apply_commands failed';
end;
$$;
revoke all on function public.apply_commands(jsonb) from public, anon, authenticated;
grant execute on function public.apply_commands(jsonb) to authenticated;

-- The first settings row of a new account, from the phone's own row (decisions/data-model.md,
-- "One write path": the registration creates it and never touches an existing one). The row is
-- checked against the map before any conversion: known keys of their JSON type, every required
-- field of the row and its client clock present, the owner, when named, the caller; the server's
-- clocks it sends are ignored. Its values must fit the table's own types and checks. Any refusal
-- is cmd_registration_refused with a fixed message, and the caller's registration fails with it.
create function public.cmd_create_settings(caller uuid, settings jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  columns jsonb;
  names text;
  values_sql text;
begin
  columns := public.cmd_wire_columns('user_settings', settings, false);
  if exists (
    select 1 from public.cmd_wire_fields() f
    where f.object = 'user_settings' and f.required and f.column_name <> 'user_id'
      and (not f.clock or f.column_name = 'client_ts') and not columns ? f.column_name
  ) then
    raise exception using errcode = '22023', message = 'a field of the row is missing';
  end if;
  if columns ? 'user_id' then
    perform public.cmd_require_caller(columns ->> 'user_id', caller);
  end if;
  columns := (columns - array(
    select f.column_name from public.cmd_wire_fields() f
    where f.object = 'user_settings' and f.clock and f.column_name <> 'client_ts'
  )) || pg_catalog.jsonb_build_object('user_id', caller);
  select pg_catalog.string_agg(pg_catalog.format('%I', c), ', '),
    pg_catalog.string_agg(pg_catalog.format('r.%I', c), ', ')
  into names, values_sql
  from pg_catalog.jsonb_object_keys(columns) c;
  execute pg_catalog.format(
    'insert into %I.%I (%s) select %s from pg_catalog.jsonb_populate_record(null::%I.%I, $1) as r '
      || 'on conflict (user_id) do nothing',
    'public', 'user_settings', names, values_sql, 'public', 'user_settings')
  using columns;
exception when others then
  if public.cmd_is_data_refusal(sqlstate) then
    raise exception using errcode = public.cmd_registration_refused(),
      message = 'the first settings row is invalid';
  end if;
  raise;
end;
$$;
revoke all on function public.cmd_create_settings(uuid, jsonb) from public, anon, authenticated;

-- The caller registers a phone of its own (decisions/account.md, "The phone registers itself"):
-- the device row if absent, and the open phone when the account has none recorded (no row, or a
-- null pointer). A phone registering while another is recorded changes nothing about the open
-- phone. It takes the account's lock first, before it reads its arguments. When this phone is the
-- open one and the account has no settings row yet, the phone's row `settings` becomes it, and
-- `settings` must be a row (SQL NULL and a JSON null are refused); otherwise `settings` is not
-- read at all. A refused first row fails the whole registration. A repeat writes nothing and
-- answers the same: whether this device is the open phone.
create function public.register_device(device_id uuid, settings jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := auth.uid();
  open_device uuid;
  is_open boolean;
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'register_device needs a signed-in caller';
  end if;
  perform public.cmd_lock_account(caller);
  if register_device.device_id is null then
    raise exception using errcode = public.cmd_registration_refused(),
      message = 'register_device needs a device';
  end if;
  insert into public.devices (id, user_id)
  values (register_device.device_id, caller)
  on conflict do nothing;
  insert into public.account_phones as recorded (user_id, device_id)
  values (caller, register_device.device_id)
  on conflict (user_id) do update set device_id = excluded.device_id
  where recorded.device_id is null;
  select recorded.device_id into open_device
  from public.account_phones as recorded
  where recorded.user_id = caller;
  is_open := open_device is not distinct from register_device.device_id;
  if is_open and not exists (select 1 from public.user_settings s where s.user_id = caller) then
    if settings is null then
      raise exception using errcode = public.cmd_registration_refused(),
        message = 'register_device needs the first row';
    end if;
    perform public.cmd_create_settings(caller, settings);
  end if;
  return public.cmd_register_answer(is_open);
exception when others then
  raise exception using errcode = sqlstate, message = 'register_device failed';
end;
$$;
revoke all on function public.register_device(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.register_device(uuid, jsonb) to authenticated;
