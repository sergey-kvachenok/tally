-- 0004: the tables a command's row changes may write and the operations each accepts: the
-- server-owned allowlist (decisions/offline.md, "Row changes"), never taken from the client. The
-- client's table names, keys and operation types are generated from it and from the tables'
-- primary keys (packages/shared/src/model/row-change-tables.generated.ts). The settings row is
-- only ever updated by a command.
create function public.cmd_row_change_tables()
returns table (table_name text, ops text[])
language sql
immutable
set search_path = ''
as $$
  values ('user_settings', array['update'])
$$;
revoke all on function public.cmd_row_change_tables() from public, anon, authenticated;

-- Each allowlisted table with its operations and its primary key's columns, in key order: the one
-- query of the key, which the write path and the generator of the client's metadata both read.
create function public.cmd_row_change_targets()
returns table (table_name text, ops text[], key text[])
language sql
stable
set search_path = ''
as $$
  select t.table_name, t.ops, array(
    select a.attname::text
    from pg_catalog.pg_constraint k
    cross join unnest(k.conkey) with ordinality as c (attnum, position)
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = c.attnum
    where k.conrelid = pg_catalog.to_regclass('public.' || t.table_name) and k.contype = 'p'
    order by c.position
  )
  from public.cmd_row_change_tables() t
  order by t.table_name
$$;
revoke all on function public.cmd_row_change_targets() from public, anon, authenticated;

-- A client's timestamp text, accepted only in its canonical form (supabase/schema/stored-instant.ts).
-- generated:begin cmd_try_timestamptz (generated; never edit by hand)
create function public.cmd_try_timestamptz(value text)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  parsed timestamptz;
begin
  parsed := value::timestamptz;
  if pg_catalog.to_char(parsed at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') = value
    and pg_catalog.date_part('year', parsed at time zone 'UTC') <= 9999 then
    return parsed;
  end if;
  return null;
exception when data_exception then
  return null;
end;
$$;
revoke all on function public.cmd_try_timestamptz(text) from public, anon, authenticated;
-- generated:end cmd_try_timestamptz

-- The map of the wire keys and the record types of the sent command and a row change
-- (supabase/schema/wire-fields.ts).
-- generated:begin wire_fields (generated; never edit by hand)
create function public.cmd_wire_fields()
returns table (object text, field text, column_name text, json_type text, nullable boolean,
  required boolean, clock boolean, is_uuid boolean, is_instant boolean)
language sql
immutable
set search_path = ''
as $$
  values
    ('cmd_envelope', 'commandId', 'command_id', 'string', false, true, false, true, false),
    ('cmd_envelope', 'kind', 'kind', 'string', false, true, false, false, false),
    ('cmd_envelope', 'clientTs', 'client_ts', 'string', false, true, false, false, true),
    ('cmd_envelope', 'deviceId', 'device_id', 'string', false, true, false, true, false),
    ('cmd_envelope', 'source', 'source', 'string', false, true, false, false, false),
    ('cmd_envelope', 'payload', 'payload', 'object', false, true, false, false, false),
    ('cmd_envelope', 'changes', 'changes', 'array', false, true, false, false, false),
    ('cmd_row_change', 'table', 'table', 'string', false, true, false, false, false),
    ('cmd_row_change', 'id', 'id', 'string', false, true, false, false, false),
    ('cmd_row_change', 'clientTs', 'client_ts', 'string', false, true, false, false, true),
    ('cmd_row_change', 'op', 'op', 'string', false, true, false, false, false),
    ('cmd_row_change', 'row', 'row', 'object', false, false, false, false, false),
    ('cmd_row_change', 'patch', 'patch', 'object', false, false, false, false, false),
    ('user_settings', 'userId', 'user_id', 'string', false, true, false, true, false),
    ('user_settings', 'locale', 'locale', 'string', false, true, false, false, false),
    ('user_settings', 'theme', 'theme', 'string', false, true, false, false, false),
    ('user_settings', 'themeMode', 'theme_mode', 'string', false, true, false, false, false),
    ('user_settings', 'timerSignal', 'timer_signal', 'string', false, true, false, false, false),
    ('user_settings', 'weightUnit', 'weight_unit', 'string', false, true, false, false, false),
    ('user_settings', 'distanceUnit', 'distance_unit', 'string', false, true, false, false, false),
    ('user_settings', 'restTimerEnabled', 'rest_timer_enabled', 'boolean', false, true, false, false, false),
    ('user_settings', 'defaultRestSec', 'default_rest_sec', 'number', false, true, false, false, false),
    ('user_settings', 'clientTs', 'client_ts', 'string', false, true, true, false, true),
    ('user_settings', 'updatedAt', 'updated_at', 'string', false, true, true, false, true),
    ('user_settings', 'createdAt', 'created_at', 'string', false, true, true, false, true)
$$;
revoke all on function public.cmd_wire_fields() from public, anon, authenticated;
create type public.cmd_envelope as (
  "command_id" text,
  "kind" text,
  "client_ts" text,
  "device_id" text,
  "source" text,
  "payload" jsonb,
  "changes" jsonb
);
create type public.cmd_row_change as (
  "table" text,
  "id" text,
  "client_ts" text,
  "op" text,
  "row" jsonb,
  "patch" jsonb
);
-- generated:end wire_fields

-- Whether a client's text is a uuid PostgreSQL reads: the server's one form check of an id, the
-- domain of every uuid column. The phone's Zod check is stricter, so whatever it sends passes.
create function public.cmd_is_uuid(value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  perform value::uuid;
  return value is not null;
exception when invalid_text_representation then
  return false;
end;
$$;
revoke all on function public.cmd_is_uuid(text) from public, anon, authenticated;

-- Each key of a client's JSON object against the map of its wire object: its column (null for a
-- key the map has not) and whether its raw JSON value is of the field's type, form and nullability.
-- Nothing is converted here: a conversion would coerce ("5" into an integer, 1 into a boolean).
create function public.cmd_wire_check(wire_object text, value jsonb)
returns table (field text, column_name text, valid boolean)
language sql
stable
set search_path = ''
as $$
  select v.key, f.column_name, coalesce(f.column_name is not null and case
    when pg_catalog.jsonb_typeof(v.value) = 'null' then f.nullable
    else pg_catalog.jsonb_typeof(v.value) = f.json_type
      and (not f.is_uuid or public.cmd_is_uuid(v.value #>> '{}'))
      and (not f.is_instant or public.cmd_try_timestamptz(v.value #>> '{}') is not null)
  end, false)
  from pg_catalog.jsonb_each(value) as v
  left join public.cmd_wire_fields() as f on f.object = wire_object and f.field = v.key
$$;
revoke all on function public.cmd_wire_check(text, jsonb) from public, anon, authenticated;

-- A wire object the map does not know is a defect of the write path, never a client's error.
create function public.cmd_wire_known(wire_object text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from public.cmd_wire_fields() f where f.object = wire_object) then
    raise exception using errcode = 'XX000', message = 'no wire object ' || wire_object;
  end if;
end;
$$;
revoke all on function public.cmd_wire_known(text) from public, anon, authenticated;

-- A client's object with its known keys renamed to their columns and the others left out,
-- values as sent. Only for reading a value whose own check follows (the order of a batch).
create function public.cmd_wire_rekey(wire_object text, value jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public.cmd_wire_known(wire_object);
  return coalesce((
    select pg_catalog.jsonb_object_agg(c.column_name, value -> c.field)
    from public.cmd_wire_check(wire_object, value) c
    where c.column_name is not null
  ), '{}'::jsonb);
end;
$$;
revoke all on function public.cmd_wire_rekey(text, jsonb) from public, anon, authenticated;

-- A client's object checked against the map and re-keyed to its columns, before any conversion:
-- it must be an object of known keys whose raw values have their field's type, form and
-- nullability, and, when asked, hold every field the map requires. Only the keys sent come back.
-- A refusal is 22023, a refusal of the client's data.
create function public.cmd_wire_columns(wire_object text, value jsonb, enforce_required boolean)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  perform public.cmd_wire_known(wire_object);
  if value is null or pg_catalog.jsonb_typeof(value) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'not an object';
  end if;
  if exists (select 1 from public.cmd_wire_check(wire_object, value) c where not c.valid) then
    raise exception using errcode = '22023', message = 'an unknown key or a value of another type';
  end if;
  if enforce_required and exists (
    select 1 from public.cmd_wire_fields() f
    where f.object = wire_object and f.required and not value ? f.field
  ) then
    raise exception using errcode = '22023', message = 'a required key is missing';
  end if;
  return public.cmd_wire_rekey(wire_object, value);
end;
$$;
revoke all on function public.cmd_wire_columns(text, jsonb, boolean) from public, anon, authenticated;

-- The columns a patch of the caller's row writes: the keys sent, checked and re-keyed; the owner
-- column, when named, must be the caller; the clocks are not the client's (decisions/offline.md,
-- "Row changes": ignored), so they are left out.
create function public.cmd_patch_columns(table_name text, patch jsonb, caller uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  columns jsonb := public.cmd_wire_columns(table_name, patch, false);
begin
  if columns ? 'user_id' and (columns ->> 'user_id')::uuid is distinct from caller then
    raise exception using errcode = '22023', message = 'a row of another account';
  end if;
  return columns - array(
    select f.column_name from public.cmd_wire_fields() f
    where f.object = table_name and (f.clock or f.column_name = 'user_id')
  );
end;
$$;
revoke all on function public.cmd_patch_columns(text, jsonb, uuid) from public, anon, authenticated;

-- A command's row changes, applied as the caller (decisions/offline.md, "Row changes"). Each
-- change must be of the wire shape, name an allowlisted table and operation, carry the command's
-- clientTs and name the caller's own row; a table keyed by anything but its owner column, or an
-- operation with no code here, is a defect of the server and fails as one (0A000). The patches of
-- one table fold in list order, the later field winning, and one statement writes the fields sent
-- while the client clock keeps the later of the row's and the command's (the last-write-wins rule
-- of decisions/data-model.md; the twin of mergeRowChange, decisions/deliberate-twins.md). An
-- update of a missing row writes nothing. Identifiers come only from the allowlist and the map.
create function public.apply_row_changes(caller uuid, client_ts timestamptz, changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  raw jsonb;
  change public.cmd_row_change;
  target record;
  folded jsonb := '{}';
  pending record;
  assignments text;
begin
  if changes is null or pg_catalog.jsonb_typeof(changes) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'changes must be an array';
  end if;
  for raw in select e.value from pg_catalog.jsonb_array_elements(changes) as e loop
    change := pg_catalog.jsonb_populate_record(
      null::public.cmd_row_change, public.cmd_wire_columns('cmd_row_change', raw, true));
    select * into target from public.cmd_row_change_targets() t
    where t.table_name = change."table" and change.op = any (t.ops);
    if not found then
      raise exception using errcode = '22023', message = 'a table or operation not allowed';
    end if;
    if public.cmd_try_timestamptz(change.client_ts) is distinct from client_ts then
      raise exception using errcode = '22023', message = 'a change of another clientTs';
    end if;
    if target.key is distinct from array['user_id'] or change.op <> 'update' then
      raise exception using errcode = '0A000', message = 'no write code for this table or operation';
    end if;
    if not public.cmd_is_uuid(change.id) or change.id::uuid <> caller then
      raise exception using errcode = '22023', message = 'a row of another account';
    end if;
    if change.patch is null then
      raise exception using errcode = '22023', message = 'an update without a patch';
    end if;
    folded := folded || pg_catalog.jsonb_build_object(target.table_name,
      coalesce(folded -> target.table_name, '{}'::jsonb)
        || public.cmd_patch_columns(target.table_name, change.patch, caller));
  end loop;
  -- GREATEST below is a construct of SQL, not a function, so it has no schema.
  for pending in select f.key as table_name, f.value as patch from pg_catalog.jsonb_each(folded) f
  loop
    select pg_catalog.string_agg(pg_catalog.format('%I = r.%I', c, c), ', ') into assignments
    from pg_catalog.jsonb_object_keys(pending.patch) c;
    execute pg_catalog.format(
      'update %I.%I as t set %s client_ts = greatest(t.client_ts, $1) '
        || 'from pg_catalog.jsonb_populate_record(null::%I.%I, $2) as r where t.user_id = $3',
      'public', pending.table_name, coalesce(assignments || ',', ''), 'public', pending.table_name)
    using client_ts, pending.patch, caller;
  end loop;
end;
$$;
revoke all on function public.apply_row_changes(uuid, timestamptz, jsonb) from public, anon, authenticated;
