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
