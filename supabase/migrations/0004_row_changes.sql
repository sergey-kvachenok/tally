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
  if value is null or value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$' then
    return null;
  end if;
  parsed := value::timestamptz;
  if pg_catalog.to_char(parsed at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') = value then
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
returns table (object text, variant text, field text, column_name text, json_type text,
  nullable boolean, required boolean, discriminator boolean, clock boolean, is_uuid boolean,
  is_instant boolean)
language sql
immutable
set search_path = ''
as $$
  values
    ('cmd_envelope', null, 'commandId', 'command_id', 'string', false, true, false, false, true, false),
    ('cmd_envelope', null, 'kind', 'kind', 'string', false, true, false, false, false, false),
    ('cmd_envelope', null, 'clientTs', 'client_ts', 'string', false, true, false, false, false, true),
    ('cmd_envelope', null, 'deviceId', 'device_id', 'string', false, true, false, false, true, false),
    ('cmd_envelope', null, 'source', 'source', 'string', false, true, false, false, false, false),
    ('cmd_envelope', null, 'payload', 'payload', 'object', false, true, false, false, false, false),
    ('cmd_envelope', null, 'changes', 'changes', 'array', false, true, false, false, false, false),
    ('cmd_row_change', 'upsert', 'table', 'table', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'upsert', 'id', 'id', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'upsert', 'clientTs', 'client_ts', 'string', false, true, false, false, false, true),
    ('cmd_row_change', 'upsert', 'op', 'op', 'string', false, true, true, false, false, false),
    ('cmd_row_change', 'upsert', 'row', 'row', 'object', false, true, false, false, false, false),
    ('cmd_row_change', 'update', 'table', 'table', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'update', 'id', 'id', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'update', 'clientTs', 'client_ts', 'string', false, true, false, false, false, true),
    ('cmd_row_change', 'update', 'op', 'op', 'string', false, true, true, false, false, false),
    ('cmd_row_change', 'update', 'patch', 'patch', 'object', false, true, false, false, false, false),
    ('cmd_row_change', 'delete', 'table', 'table', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'delete', 'id', 'id', 'string', false, true, false, false, false, false),
    ('cmd_row_change', 'delete', 'clientTs', 'client_ts', 'string', false, true, false, false, false, true),
    ('cmd_row_change', 'delete', 'op', 'op', 'string', false, true, true, false, false, false),
    ('user_settings', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('user_settings', null, 'locale', 'locale', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'theme', 'theme', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'themeMode', 'theme_mode', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'timerSignal', 'timer_signal', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'weightUnit', 'weight_unit', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'distanceUnit', 'distance_unit', 'string', false, true, false, false, false, false),
    ('user_settings', null, 'restTimerEnabled', 'rest_timer_enabled', 'boolean', false, true, false, false, false, false),
    ('user_settings', null, 'defaultRestSec', 'default_rest_sec', 'number', false, true, false, false, false, false),
    ('user_settings', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('user_settings', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('user_settings', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true)
$$;
revoke all on function public.cmd_wire_fields() from public, anon, authenticated;
create type public.cmd_envelope as (
  "command_id" jsonb,
  "kind" jsonb,
  "client_ts" jsonb,
  "device_id" jsonb,
  "source" jsonb,
  "payload" jsonb,
  "changes" jsonb
);
create type public.cmd_row_change as (
  "table" jsonb,
  "id" jsonb,
  "client_ts" jsonb,
  "op" jsonb,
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

-- The text of a client's raw JSON value when it is a JSON string; none for any other value. A
-- client's text that decides something before its object is checked (an order, a form, an echoed
-- id) is read only through this: `->>` would give the text of a number or an object as well.
create function public.cmd_json_text(value jsonb)
returns text
language sql
immutable
set search_path = ''
return case when pg_catalog.jsonb_typeof(value) = 'string' then value #>> '{}' end;
revoke all on function public.cmd_json_text(jsonb) from public, anon, authenticated;

-- The camelCase key of a column of a wire object. A column the map has not is a defect of the
-- write path, never a client's error: the write path names a field only through this, or through
-- the attributes of a generated record type, so a renamed key fails its first call loudly.
create function public.cmd_wire_key(wire_object text, column_name text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  found_key text;
begin
  select f.field into found_key from public.cmd_wire_fields() f
  where f.object = wire_object and f.column_name = cmd_wire_key.column_name
  limit 1;
  if found_key is null then
    raise exception using errcode = 'XX000', message = 'no wire field ' || wire_object || '.'
      || cmd_wire_key.column_name;
  end if;
  return found_key;
end;
$$;
revoke all on function public.cmd_wire_key(text, text) from public, anon, authenticated;

-- The rows of the map a client's object is checked against: its wire object's, and for a union
-- those of the form its discriminator names, read raw as a JSON string (none, when it names none).
-- An unknown wire object is a defect of the write path and fails as one.
create function public.cmd_wire_form(wire_object text, value jsonb)
returns setof record
language plpgsql
stable
set search_path = ''
as $$
declare
  form text;
begin
  if not exists (select 1 from public.cmd_wire_fields() f where f.object = wire_object) then
    raise exception using errcode = 'XX000', message = 'no wire object ' || wire_object;
  end if;
  select public.cmd_json_text(value -> f.field) into form from public.cmd_wire_fields() f
  where f.object = wire_object and f.discriminator
  limit 1;
  return query select f.field, f.column_name, f.json_type, f.nullable, f.required, f.clock,
    f.is_uuid, f.is_instant
  from public.cmd_wire_fields() f
  where f.object = wire_object and f.variant is not distinct from form;
end;
$$;
revoke all on function public.cmd_wire_form(text, jsonb) from public, anon, authenticated;

-- Each key of a client's JSON object against the form it is checked against: its column (null for
-- a key the form does not permit) and whether its raw JSON value is of the field's type, form and
-- nullability. Nothing is converted here: a conversion would coerce ("5" into an integer, 1 into
-- a boolean), and a timestamp's spelling is checked before any cast (cmd_try_timestamptz).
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
  from pg_catalog.jsonb_each(cmd_wire_check.value) as v
  -- The parameter by its function's name: a bare `value` here would be v's column.
  left join public.cmd_wire_form(cmd_wire_check.wire_object, cmd_wire_check.value)
    as f (field text, column_name text,
    json_type text, nullable boolean, required boolean, clock boolean, is_uuid boolean,
    is_instant boolean) on f.field = v.key
$$;
revoke all on function public.cmd_wire_check(text, jsonb) from public, anon, authenticated;

-- A client's object with the keys its form permits renamed to their columns and the others left
-- out, values as sent (raw JSON). Read through a generated record type, nothing is converted.
create function public.cmd_wire_rekey(wire_object text, value jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(pg_catalog.jsonb_object_agg(c.column_name, cmd_wire_rekey.value -> c.field),
    '{}'::jsonb)
  from public.cmd_wire_check(cmd_wire_rekey.wire_object, cmd_wire_rekey.value) c
  where c.column_name is not null
$$;
revoke all on function public.cmd_wire_rekey(text, jsonb) from public, anon, authenticated;

-- A client's object checked against its form and re-keyed to its columns, before any conversion:
-- it must be an object of permitted keys whose raw values have their field's type, form and
-- nullability, and, when asked, hold every field the form requires. Only the keys sent come
-- back, raw. A refusal is 22023, a refusal of the client's data.
create function public.cmd_wire_columns(wire_object text, value jsonb, enforce_required boolean)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if value is null or pg_catalog.jsonb_typeof(value) is distinct from 'object' then
    raise exception using errcode = '22023', message = 'not an object';
  end if;
  if exists (select 1 from public.cmd_wire_check(wire_object, value) c where not c.valid) then
    raise exception using errcode = '22023', message = 'an unknown key or a value of another type';
  end if;
  if enforce_required and exists (
    select 1 from public.cmd_wire_form(wire_object, value) as f (field text, column_name text,
      json_type text, nullable boolean, required boolean, clock boolean, is_uuid boolean,
      is_instant boolean)
    where f.required and not value ? f.field
  ) then
    raise exception using errcode = '22023', message = 'a required key is missing';
  end if;
  return public.cmd_wire_rekey(wire_object, value);
end;
$$;
revoke all on function public.cmd_wire_columns(text, jsonb, boolean) from public, anon, authenticated;

-- Refuses a client's value that names the owner of a row unless it is the caller's id: the owner
-- column of a row or a patch, and the key of a change to a table keyed by its owner column. Text
-- that is no uuid names no caller. A refusal is 22023, a refusal of the client's data.
create function public.cmd_require_caller(owner_id text, caller uuid)
returns void
language plpgsql
immutable
set search_path = ''
as $$
declare
  owner uuid;
begin
  if public.cmd_is_uuid(owner_id) then
    owner := owner_id::uuid;
  end if;
  if owner is distinct from caller then
    raise exception using errcode = '22023', message = 'a row of another account';
  end if;
end;
$$;
revoke all on function public.cmd_require_caller(text, uuid) from public, anon, authenticated;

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
  if columns ? 'user_id' then
    perform public.cmd_require_caller(columns ->> 'user_id', caller);
  end if;
  return columns - array(
    select f.column_name from public.cmd_wire_fields() f
    where f.object = table_name and (f.clock or f.column_name = 'user_id')
  );
end;
$$;
revoke all on function public.cmd_patch_columns(text, jsonb, uuid) from public, anon, authenticated;

-- A command's row changes, applied as the caller in list order (decisions/offline.md, "Row
-- changes"). Each change is checked raw against the form of its operation (a key that form does
-- not permit, such as a row on an update, is refused), then must name an allowlisted table and
-- operation, carry the command's clientTs and name the caller's own row; a table keyed by anything
-- but its owner column, or an operation with no code here, is a defect of the server and fails as
-- one (0A000). Each change is then written by a statement of its own, so every value sent meets
-- its column's type and checks, a later change's field winning by order; the client clock keeps
-- the later of the row's and the command's (the last-write-wins rule of decisions/data-model.md;
-- the twin of mergeRowChange, decisions/deliberate-twins.md). An update of a missing row writes
-- nothing. Identifiers come only from the allowlist and the map.
create function public.apply_row_changes(caller uuid, client_ts timestamptz, changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  raw jsonb;
  change public.cmd_row_change;
  target record;
  columns jsonb;
  assignments text;
begin
  if changes is null or pg_catalog.jsonb_typeof(changes) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'changes must be an array';
  end if;
  for raw in select e.value from pg_catalog.jsonb_array_elements(changes) as e loop
    change := pg_catalog.jsonb_populate_record(
      null::public.cmd_row_change, public.cmd_wire_columns('cmd_row_change', raw, true));
    select * into target from public.cmd_row_change_targets() t
    where t.table_name = change."table" #>> '{}' and change.op #>> '{}' = any (t.ops);
    if not found then
      raise exception using errcode = '22023', message = 'a table or operation not allowed';
    end if;
    if public.cmd_try_timestamptz(change.client_ts #>> '{}') is distinct from client_ts then
      raise exception using errcode = '22023', message = 'a change of another clientTs';
    end if;
    if target.key is distinct from array['user_id'] or change.op #>> '{}' <> 'update' then
      raise exception using errcode = '0A000', message = 'no write code for this table or operation';
    end if;
    perform public.cmd_require_caller(change.id #>> '{}', caller);
    columns := public.cmd_patch_columns(target.table_name, change.patch, caller);
    select pg_catalog.string_agg(pg_catalog.format('%I = r.%I', c, c), ', ') into assignments
    from pg_catalog.jsonb_object_keys(columns) c;
    -- GREATEST below is a construct of SQL, not a function, so it has no schema.
    execute pg_catalog.format(
      'update %I.%I as t set %s client_ts = greatest(t.client_ts, $1) '
        || 'from pg_catalog.jsonb_populate_record(null::%I.%I, $2) as r where t.user_id = $3',
      'public', target.table_name, coalesce(assignments || ',', ''), 'public', target.table_name)
    using client_ts, columns, caller;
  end loop;
end;
$$;
revoke all on function public.apply_row_changes(uuid, timestamptz, jsonb) from public, anon, authenticated;
