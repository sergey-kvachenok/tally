-- 0004: the tables a command's row changes may write and the operations each accepts: the
-- server-owned allowlist (decisions/offline.md, "Row changes"), never taken from the client. The
-- client's table names, keys and operation types are generated from it and from the tables'
-- primary keys (packages/shared/src/model/row-change-tables.generated.ts). The settings row is
-- only ever updated by a command; every other row is written whole, and the row of a catalog
-- exercise's edits is never deleted: a reset clears it. An own group and the place of a group are never
-- deleted either: a group only goes to the archive.
create function public.cmd_row_change_tables()
returns table (table_name text, ops text[])
language sql
immutable
set search_path = ''
as $$
  values
    ('user_settings', array['update']),
    ('own_groups', array['upsert']),
    ('group_places', array['upsert']),
    ('archived_groups', array['upsert', 'delete']),
    ('exercises', array['upsert', 'delete']),
    ('exercise_sets', array['upsert', 'delete']),
    ('exercise_edits', array['upsert']),
    ('exercise_edit_sets', array['upsert', 'delete']),
    ('archived_exercises', array['upsert', 'delete']),
    ('workouts', array['upsert']),
    ('workout_exercises', array['upsert', 'delete']),
    ('workout_sets', array['upsert', 'delete'])
$$;
revoke all on function public.cmd_row_change_tables() from public, anon, authenticated;

-- Each allowlisted table with its operations, its primary key's columns in key order, and its depth in
-- the foreign keys between the allowlisted tables (0: it refers to none of them; otherwise one more
-- than the deepest table it refers to): the one query of the key and of the order, which the write
-- path and the generator of the client's metadata both read. Tables that refer to each other in a
-- circle have no such order: the depth stops at the number of tables.
create function public.cmd_row_change_targets()
returns table (table_name text, ops text[], key text[], depth integer)
language sql
stable
set search_path = ''
as $$
  with recursive listed as (
    select t.table_name, t.ops, pg_catalog.to_regclass('public.' || t.table_name) as id
    from public.cmd_row_change_tables() t
  ), depths as (
    select l.id, 0 as depth from listed l
    union
    select k.conrelid, d.depth + 1
    from depths d
    join pg_catalog.pg_constraint k
      on k.contype = 'f' and k.confrelid = d.id and k.conrelid <> k.confrelid
    where k.conrelid in (select l.id from listed l)
      and d.depth < (select pg_catalog.count(*) from listed)
  )
  select l.table_name, l.ops, array(
    select a.attname::text
    from pg_catalog.pg_constraint k
    cross join unnest(k.conkey) with ordinality as c (attnum, position)
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = c.attnum
    where k.conrelid = l.id and k.contype = 'p'
    order by c.position
  ), (select pg_catalog.max(d.depth) from depths d where d.id = l.id)
  from listed l
  order by l.table_name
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
returns table (
  object text,
  variant text,
  field text,
  column_name text,
  json_type text,
  nullable boolean,
  required boolean,
  discriminator boolean,
  clock boolean,
  is_uuid boolean,
  is_instant boolean
)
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
    ('user_settings', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('own_groups', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('own_groups', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('own_groups', null, 'name', 'name', 'string', false, true, false, false, false, false),
    ('own_groups', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('own_groups', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('own_groups', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('group_places', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('group_places', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('group_places', null, 'muscleGroup', 'muscle_group', 'string', true, true, false, false, false, false),
    ('group_places', null, 'ownGroupId', 'own_group_id', 'string', true, true, false, false, true, false),
    ('group_places', null, 'position', 'position', 'number', false, true, false, false, false, false),
    ('group_places', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('group_places', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('group_places', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('archived_groups', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('archived_groups', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('archived_groups', null, 'muscleGroup', 'muscle_group', 'string', true, true, false, false, false, false),
    ('archived_groups', null, 'ownGroupId', 'own_group_id', 'string', true, true, false, false, true, false),
    ('archived_groups', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('archived_groups', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('archived_groups', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('exercises', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('exercises', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('exercises', null, 'name', 'name', 'string', false, true, false, false, false, false),
    ('exercises', null, 'type', 'type', 'string', false, true, false, false, false, false),
    ('exercises', null, 'muscleGroup', 'muscle_group', 'string', true, true, false, false, false, false),
    ('exercises', null, 'ownGroupId', 'own_group_id', 'string', true, true, false, false, true, false),
    ('exercises', null, 'recordsDistance', 'records_distance', 'boolean', false, true, false, false, false, false),
    ('exercises', null, 'recordsTime', 'records_time', 'boolean', false, true, false, false, false, false),
    ('exercises', null, 'recordsReps', 'records_reps', 'boolean', false, true, false, false, false, false),
    ('exercises', null, 'equipment', 'equipment', 'string', true, true, false, false, false, false),
    ('exercises', null, 'ownEquipment', 'own_equipment', 'string', true, true, false, false, false, false),
    ('exercises', null, 'usesOwnEquipment', 'uses_own_equipment', 'boolean', false, true, false, false, false, false),
    ('exercises', null, 'weightUnit', 'weight_unit', 'string', true, true, false, false, false, false),
    ('exercises', null, 'weightStep', 'weight_step', 'number', true, true, false, false, false, false),
    ('exercises', null, 'ownWeightStep', 'own_weight_step', 'number', true, true, false, false, false, false),
    ('exercises', null, 'usesOwnWeightStep', 'uses_own_weight_step', 'boolean', false, true, false, false, false, false),
    ('exercises', null, 'weightStepUnit', 'weight_step_unit', 'string', true, true, false, false, false, false),
    ('exercises', null, 'distanceUnit', 'distance_unit', 'string', true, true, false, false, false, false),
    ('exercises', null, 'timerMode', 'timer_mode', 'string', true, true, false, false, false, false),
    ('exercises', null, 'restSec', 'rest_sec', 'number', true, true, false, false, false, false),
    ('exercises', null, 'note', 'note', 'string', true, true, false, false, false, false),
    ('exercises', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('exercises', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('exercises', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('exercise_sets', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('exercise_sets', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('exercise_sets', null, 'exerciseId', 'exercise_id', 'string', false, true, false, false, true, false),
    ('exercise_sets', null, 'position', 'position', 'number', false, true, false, false, false, false),
    ('exercise_sets', null, 'weight', 'weight', 'number', true, true, false, false, false, false),
    ('exercise_sets', null, 'weightUnit', 'weight_unit', 'string', true, true, false, false, false, false),
    ('exercise_sets', null, 'distance', 'distance', 'number', true, true, false, false, false, false),
    ('exercise_sets', null, 'distanceUnit', 'distance_unit', 'string', true, true, false, false, false, false),
    ('exercise_sets', null, 'reps', 'reps', 'number', true, true, false, false, false, false),
    ('exercise_sets', null, 'timeSec', 'time_sec', 'number', true, true, false, false, false, false),
    ('exercise_sets', null, 'isCustomized', 'is_customized', 'boolean', false, true, false, false, false, false),
    ('exercise_sets', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('exercise_sets', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('exercise_sets', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('exercise_edits', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('exercise_edits', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('exercise_edits', null, 'exerciseSlug', 'exercise_slug', 'string', false, true, false, false, false, false),
    ('exercise_edits', null, 'name', 'name', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'type', 'type', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'muscleGroup', 'muscle_group', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'ownGroupId', 'own_group_id', 'string', true, true, false, false, true, false),
    ('exercise_edits', null, 'changesGroup', 'changes_group', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'recordsDistance', 'records_distance', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'recordsTime', 'records_time', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'recordsReps', 'records_reps', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'equipment', 'equipment', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'ownEquipment', 'own_equipment', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'usesOwnEquipment', 'uses_own_equipment', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'weightUnit', 'weight_unit', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'weightStep', 'weight_step', 'number', true, true, false, false, false, false),
    ('exercise_edits', null, 'ownWeightStep', 'own_weight_step', 'number', true, true, false, false, false, false),
    ('exercise_edits', null, 'usesOwnWeightStep', 'uses_own_weight_step', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'weightStepUnit', 'weight_step_unit', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'distanceUnit', 'distance_unit', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'timerMode', 'timer_mode', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'restSec', 'rest_sec', 'number', true, true, false, false, false, false),
    ('exercise_edits', null, 'note', 'note', 'string', true, true, false, false, false, false),
    ('exercise_edits', null, 'changesEquipment', 'changes_equipment', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'changesCardioFields', 'changes_cardio_fields', 'boolean', false, true, false, false, false, false),
    ('exercise_edits', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('exercise_edits', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('exercise_edits', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('exercise_edit_sets', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('exercise_edit_sets', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('exercise_edit_sets', null, 'editsId', 'edits_id', 'string', false, true, false, false, true, false),
    ('exercise_edit_sets', null, 'position', 'position', 'number', false, true, false, false, false, false),
    ('exercise_edit_sets', null, 'weight', 'weight', 'number', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'weightUnit', 'weight_unit', 'string', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'distance', 'distance', 'number', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'distanceUnit', 'distance_unit', 'string', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'reps', 'reps', 'number', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'timeSec', 'time_sec', 'number', true, true, false, false, false, false),
    ('exercise_edit_sets', null, 'isCustomized', 'is_customized', 'boolean', false, true, false, false, false, false),
    ('exercise_edit_sets', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('exercise_edit_sets', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('exercise_edit_sets', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('archived_exercises', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('archived_exercises', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('archived_exercises', null, 'exerciseSlug', 'exercise_slug', 'string', false, true, false, false, false, false),
    ('archived_exercises', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('archived_exercises', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('archived_exercises', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('workouts', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('workouts', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('workouts', null, 'startedAt', 'started_at', 'string', false, true, false, false, false, true),
    ('workouts', null, 'finishedAt', 'finished_at', 'string', true, true, false, false, false, true),
    ('workouts', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('workouts', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('workouts', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('workout_exercises', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('workout_exercises', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('workout_exercises', null, 'workoutId', 'workout_id', 'string', false, true, false, false, true, false),
    ('workout_exercises', null, 'position', 'position', 'number', false, true, false, false, false, false),
    ('workout_exercises', null, 'exerciseSlug', 'exercise_slug', 'string', true, true, false, false, false, false),
    ('workout_exercises', null, 'exerciseId', 'exercise_id', 'string', true, true, false, false, true, false),
    ('workout_exercises', null, 'type', 'type', 'string', false, true, false, false, false, false),
    ('workout_exercises', null, 'recordsDistance', 'records_distance', 'boolean', false, true, false, false, false, false),
    ('workout_exercises', null, 'recordsTime', 'records_time', 'boolean', false, true, false, false, false, false),
    ('workout_exercises', null, 'recordsReps', 'records_reps', 'boolean', false, true, false, false, false, false),
    ('workout_exercises', null, 'weightUnit', 'weight_unit', 'string', false, true, false, false, false, false),
    ('workout_exercises', null, 'distanceUnit', 'distance_unit', 'string', false, true, false, false, false, false),
    ('workout_exercises', null, 'weightStep', 'weight_step', 'number', false, true, false, false, false, false),
    ('workout_exercises', null, 'ownWeightStep', 'own_weight_step', 'number', true, true, false, false, false, false),
    ('workout_exercises', null, 'usesOwnWeightStep', 'uses_own_weight_step', 'boolean', false, true, false, false, false, false),
    ('workout_exercises', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('workout_exercises', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('workout_exercises', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true),
    ('workout_sets', null, 'id', 'id', 'string', false, true, false, false, true, false),
    ('workout_sets', null, 'userId', 'user_id', 'string', false, true, false, false, true, false),
    ('workout_sets', null, 'workoutExerciseId', 'workout_exercise_id', 'string', false, true, false, false, true, false),
    ('workout_sets', null, 'position', 'position', 'number', false, true, false, false, false, false),
    ('workout_sets', null, 'weight', 'weight', 'number', true, true, false, false, false, false),
    ('workout_sets', null, 'distance', 'distance', 'number', true, true, false, false, false, false),
    ('workout_sets', null, 'reps', 'reps', 'number', true, true, false, false, false, false),
    ('workout_sets', null, 'timeSec', 'time_sec', 'number', true, true, false, false, false, false),
    ('workout_sets', null, 'doneAt', 'done_at', 'string', true, true, false, false, false, true),
    ('workout_sets', null, 'clientTs', 'client_ts', 'string', false, true, false, true, false, true),
    ('workout_sets', null, 'updatedAt', 'updated_at', 'string', false, true, false, true, false, true),
    ('workout_sets', null, 'createdAt', 'created_at', 'string', false, true, false, true, false, true)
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
returns table (field text, column_name text, json_type text, nullable boolean, required boolean,
  clock boolean, is_uuid boolean, is_instant boolean)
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
  left join public.cmd_wire_form(cmd_wire_check.wire_object, cmd_wire_check.value) as f
    on f.field = v.key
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
    select 1 from public.cmd_wire_form(wire_object, value) as f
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

-- The columns a change writes to a row of the caller: the keys sent, checked and re-keyed; the owner
-- column, when named, must be the caller; the clocks are not the client's (decisions/offline.md,
-- "Row changes": ignored), so they are left out. A whole row must name every column but these.
create function public.cmd_change_columns(
  table_name text, fields jsonb, caller uuid, is_whole boolean)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  columns jsonb := public.cmd_wire_columns(table_name, fields, false);
begin
  if columns ? 'user_id' then
    perform public.cmd_require_caller(columns ->> 'user_id', caller);
  end if;
  if is_whole and exists (
    select 1 from public.cmd_wire_form(table_name, fields) f
    where not f.clock and f.column_name <> 'user_id' and not columns ? f.column_name
  ) then
    raise exception using errcode = '22023', message = 'a row without one of its fields';
  end if;
  return columns - array(
    select f.column_name from public.cmd_wire_fields() f
    where f.object = table_name and f.clock
  );
end;
$$;
revoke all on function public.cmd_change_columns(text, jsonb, uuid, boolean)
  from public, anon, authenticated;

-- Writes one change to the row of the caller whose key it names; `columns` are what cmd_change_columns
-- gave it (none for a delete), and a key among them must be the change's. An upsert writes its fields over the caller's row, or makes the row, the
-- column defaults under its fields. The client clock keeps the later of the row's and the command's
-- (the last-write-wins rule of decisions/data-model.md; the twin of mergeRowChange, decisions/
-- deliberate-twins.md). An update or a delete of a missing row writes nothing. A row of another account
-- is never written: the change is refused, by the key when an upsert would make the row again. The
-- account's lock (cmd_lock_account) keeps the caller's own rows from changing in between.
create function public.cmd_write_row(
  table_name text, key text, op text, id uuid, columns jsonb, caller uuid, client_ts timestamptz)
returns void
language plpgsql
set search_path = ''
as $$
declare
  assignments text;
  written bigint;
  is_taken boolean;
begin
  if op = 'delete' then
    execute pg_catalog.format(
      'delete from public.%I as t where t.%I = $1 and t.user_id = $2', table_name, key)
    using id, caller;
  elsif op in ('update', 'upsert') then
    if columns ? key and (columns ->> key)::uuid <> id then
      raise exception using errcode = '22023', message = 'a row of another id';
    end if;
    -- Whose row it is comes from the change's id and the caller, never from the fields sent.
    select pg_catalog.string_agg(pg_catalog.format('%1$I = r.%1$I, ', c), '') into assignments
    from pg_catalog.jsonb_object_keys(columns - array[key, 'user_id']) c;
    columns := columns || pg_catalog.jsonb_build_object(
      key, id, 'user_id', caller, 'client_ts', client_ts);
    -- GREATEST is a construct of SQL, not a function, so it has no schema.
    execute pg_catalog.format(
      'update public.%1$I as t set %2$s client_ts = greatest(t.client_ts, r.client_ts) '
        || 'from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) as r '
        || 'where t.%3$I = r.%3$I and t.user_id = r.user_id',
      table_name, coalesce(assignments, ''), key)
    using columns;
  else
    raise exception using errcode = '0A000', message = 'no write code for this operation';
  end if;
  get diagnostics written = row_count;
  if written > 0 then
    return;
  end if;
  if op = 'upsert' then
    execute (
      select pg_catalog.format('insert into public.%1$I (%2$s) select %2$s '
        || 'from pg_catalog.jsonb_populate_record(null::public.%1$I, $1)',
        table_name, pg_catalog.string_agg(pg_catalog.quote_ident(c), ', '))
      from pg_catalog.jsonb_object_keys(columns) c)
    using columns;
    return;
  end if;
  execute pg_catalog.format(
    'select exists (select from public.%I as t where t.%I = $1)', table_name, key)
  into is_taken using id;
  if is_taken then
    raise exception using errcode = '22023', message = 'a row of another account';
  end if;
end;
$$;
revoke all on function public.cmd_write_row(text, text, text, uuid, jsonb, uuid, timestamptz)
  from public, anon, authenticated;

-- A command's row changes, applied as the caller (decisions/offline.md, "Row changes"). Each change is
-- first checked raw against the form of its operation (a key that form does not permit, such as a row
-- on an update, is refused); it must name an allowlisted table and operation, carry the command's
-- clientTs and name a row by a uuid: on a table keyed by its owner column, the caller's. Then the rows
-- are written in the order of the tables' depth in the foreign keys: deletes from the children up,
-- writes from the parents down. The changes of one row keep their list order: a change before the
-- row's last delete leaves nothing behind, so only that delete and what follows it are written.
-- Every write is a statement of its own (cmd_write_row), so each value sent meets its column's type
-- and checks, a later change's field winning by order. Identifiers come only from the allowlist, the
-- catalog and the map.
create function public.apply_row_changes(caller uuid, client_ts timestamptz, changes jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  raw jsonb;
  change public.cmd_row_change;
  checked public.cmd_row_change[] := '{}';
  target record;
  step record;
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
    if pg_catalog.cardinality(target.key) <> 1 then
      raise exception using errcode = '0A000', message = 'no write code for this key';
    end if;
    if target.key = array['user_id'] then
      perform public.cmd_require_caller(change.id #>> '{}', caller);
    elsif not public.cmd_is_uuid(change.id #>> '{}') then
      raise exception using errcode = '22023', message = 'an id that is no uuid';
    end if;
    checked := checked || change;
  end loop;
  for step in
    with listed as (
      select t.table_name, t.key[1] as key, t.depth, c.op #>> '{}' as op,
        (c.id #>> '{}')::uuid as id, coalesce(c."row", c.patch) as fields, c.ordinality as place
      from unnest(checked) with ordinality as c
      join public.cmd_row_change_targets() t on t.table_name = c."table" #>> '{}'
    ), placed as (
      select l.*, pg_catalog.max(l.place) filter (where l.op = 'delete')
        over (partition by l.table_name, l.id) as deleted_at
      from listed l
    )
    select p.* from placed p
    where p.deleted_at is null or p.place >= p.deleted_at
    order by p.op <> 'delete', case when p.op = 'delete' then - p.depth else p.depth end, p.place
  loop
    perform public.cmd_write_row(step.table_name, step.key, step.op, step.id,
      case when step.op <> 'delete' then
        public.cmd_change_columns(step.table_name, step.fields, caller, step.op = 'upsert') end,
      caller, client_ts);
  end loop;
end;
$$;
revoke all on function public.apply_row_changes(uuid, timestamptz, jsonb) from public, anon, authenticated;
