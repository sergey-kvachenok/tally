-- 0051: the server applies the row changes the phone computed (RowChange[] of
-- packages/shared/src/commands/apply/row-change.ts) with one generic function, so business
-- rules live only in the shared appliers. An envelope that carries `changes` takes this path;
-- any other envelope keeps the per-command apply_<kind> path (legacy until the client sends
-- changes). Over 200 lines: whitelist, validation, merge, write and dispatch read as one unit.
-- The envelope cap (cmd_max_envelope_bytes, 0043) measures the whole envelope, changes included.

-- The tables a change may write and the ops each accepts: a server-owned security allowlist,
-- twin of TABLE_NAME minus PHONE_ONLY_TABLES (packages/shared model/table-name.ts;
-- tests/constants.test.ts compares them), never taken from the client. The key (pk) and the
-- rank come from pg_constraint: rank is the table's depth in the foreign keys among these
-- tables (a cycle stops the walk); deletes run child-first, writes parent-first, since the
-- phone's SQLite has no foreign keys and its list order is not FK-safe.
create or replace function public.cmd_row_change_tables()
returns table (tbl text, ops text[], rank integer, pk text)
language sql stable
as $$
  with recursive listed (tbl, ops) as (
    values
      ('user_settings', '{upsert,update}'::text[]),
      ('ui_events', '{upsert}'::text[]),
      ('user_exercises', '{upsert,update,delete}'::text[]),
      ('workouts', '{upsert,update,delete}'::text[]),
      ('workout_exercises', '{upsert,update,delete}'::text[]),
      ('sets', '{upsert,update,delete}'::text[]),
      ('notes', '{upsert,update,delete}'::text[])),
  refs (child, parent) as (
    select c.conrelid::regclass, c.confrelid::regclass from pg_constraint c
    where c.contype = 'f' and c.conrelid <> c.confrelid),
  depth (tbl, d) as (
    select l.tbl, 0 from listed l
    union all
    select l.tbl, depth.d + 1 from depth
    join refs r on r.parent = format('public.%I', depth.tbl)::regclass
    join listed l on format('public.%I', l.tbl)::regclass = r.child)
    cycle tbl set is_cycle using path
  select l.tbl, l.ops, (select max(d) from depth where depth.tbl = l.tbl)::integer,
    (select a.attname::text from pg_constraint k
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
      where k.conrelid = format('public.%I', l.tbl)::regclass and k.contype = 'p')
  from listed l;
$$;

-- The stored columns of a table and the scale of each numeric(p, s). created_at, updated_at
-- (server clocks) and generated columns may be named by a row but are never written.
create or replace function public.cmd_row_change_columns(p_table text)
returns table (col text, writable boolean, scale integer)
language sql stable
as $$
  select a.attname::text,
    a.attgenerated = '' and a.attname not in ('created_at', 'updated_at'),
    case when a.atttypid = 'numeric'::regtype and a.atttypmod >= 4
      then (a.atttypmod - 4) & 65535 end
  from pg_attribute a
  where a.attrelid = format('public.%I', p_table)::regclass and a.attnum > 0
    and not a.attisdropped;
$$;

-- The fields of a row or patch: camelCase keys naming columns of the table, the id (if named)
-- equal to the change's, decimals as numbers with no more places than the column stores
-- (validation refuses, never rounds).
create or replace function public.cmd_row_fields_valid(p_table text, f jsonb, p_id text)
returns boolean
language sql stable
as $$
  select jsonb_typeof(f) = 'object'
    and not exists (select 1 from jsonb_object_keys(f) k where k !~ '^[a-z][a-zA-Z0-9]*$')
    and not exists (
      select 1 from jsonb_each(public.cmd_snake_keys(f)) e
      left join public.cmd_row_change_columns(p_table) k on k.col = e.key
      where k.col is null
        or (k.col = 'id' and public.cmd_try_uuid(e.value #>> '{}')
          is distinct from public.cmd_try_uuid(p_id))
        or (k.scale is not null and jsonb_typeof(e.value) not in ('number', 'null'))
        or (k.scale is not null and jsonb_typeof(e.value) = 'number'
          and (e.value::text)::numeric <> round((e.value::text)::numeric, k.scale)));
$$;

-- One change is a RowChange of a listed table and op: its keys, a uuid id (settings: the
-- caller), the command's clientTs and valid fields.
create or replace function public.cmd_row_change_valid(
  p_user_id uuid, p_client_ts timestamptz, c jsonb)
returns boolean
language sql stable
as $$
  select coalesce((
    select (c ->> 'op') = any (t.ops)
      and public.cmd_keys_valid(c, array['table', 'op', 'id', 'clientTs'] ||
        case c ->> 'op' when 'upsert' then '{row}'::text[] when 'update' then '{patch}' else '{}' end)
      and public.cmd_try_uuid(c ->> 'id') is not null
      and (t.pk <> 'user_id' or public.cmd_try_uuid(c ->> 'id') = p_user_id)
      and public.cmd_try_timestamptz(c ->> 'clientTs') = p_client_ts
      and public.cmd_row_fields_valid(t.tbl, coalesce(c -> 'row', c -> 'patch', '{}'), c ->> 'id')
    from public.cmd_row_change_tables() t
    where jsonb_typeof(c) = 'object' and t.tbl = c ->> 'table'), false);
$$;

-- mergeRowChange (packages/shared merge-row-change.ts) over snake_case rows: a delete removes
-- the row, an upsert writes all given fields (over an existing row it keeps the row's clock),
-- an update writes its patch to an existing row only; client_ts = greatest(row, change) and
-- lifecycle_ts never moves back. Null = no row.
create or replace function public.cmd_merge_row_change(
  cur jsonb, p_op text, f jsonb, p_ts timestamptz)
returns jsonb
language plpgsql immutable
as $$
declare
  v jsonb;
begin
  if p_op = 'delete' or (p_op = 'update' and cur is null) then
    return null;
  end if;
  v := coalesce(cur, '{}') || f;
  if p_op = 'upsert' and cur ? 'client_ts' then
    v := v || jsonb_build_object('client_ts', cur -> 'client_ts');
  end if;
  if v ? 'client_ts' then
    v := v || jsonb_build_object('client_ts', greatest((v ->> 'client_ts')::timestamptz, p_ts));
  end if;
  if jsonb_typeof(cur -> 'lifecycle_ts') = 'string' and jsonb_typeof(v -> 'lifecycle_ts') = 'string' then
    v := v || jsonb_build_object('lifecycle_ts',
      greatest((v ->> 'lifecycle_ts')::timestamptz, (cur ->> 'lifecycle_ts')::timestamptz));
  end if;
  return v;
end;
$$;

-- The defaults of a table's writable columns (client_ts excluded: it is the change's clock),
-- under the fields of a row a change creates, so a column the phone does not know yet gets
-- its default, as an insert naming only the given columns would.
create or replace function public.cmd_row_defaults(p_table text)
returns jsonb
language plpgsql stable
as $$
declare
  v jsonb;
begin
  execute (
    select format('select jsonb_build_object(%s)', coalesce(string_agg(
      format('%L, %s', a.attname, pg_get_expr(d.adbin, d.adrelid)), ', '), ''))
    from pg_attrdef d
    join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    join public.cmd_row_change_columns(p_table) k on k.col = a.attname::text
    where d.adrelid = format('public.%I', p_table)::regclass and k.writable
      and k.col <> 'client_ts')
  into v;
  return v;
end;
$$;

-- One table's changes merged in list order onto its stored rows, read in one statement:
-- {gone: ids to delete, rows: rows to write in first-touch order, owner fields forced}. Null
-- when an id belongs to another account (security definer sees every row).
create or replace function public.cmd_fold_row_changes(
  p_user_id uuid, p_device_id uuid, p_table text, p_pk text, p_changes jsonb)
returns jsonb
language plpgsql stable
as $$
declare
  v_ids text[];
  v_stored jsonb;
  v_foreign boolean;
  v_next jsonb := '{}';
  v_base jsonb;
  v_owner jsonb := jsonb_build_object('user_id', p_user_id);
  v_id text;
  c jsonb;
begin
  v_ids := array(
    select (e.value ->> 'id')::uuid::text from jsonb_array_elements(p_changes)
      with ordinality e (value, idx)
    where e.value ->> 'table' = p_table group by 1 order by min(e.idx));
  execute format('select coalesce(jsonb_object_agg(t.%1$I, to_jsonb(t)), ''{}''),
      coalesce(bool_or(t.user_id <> $2), false)
    from public.%2$I t where t.%1$I = any ($1::uuid[])', p_pk, p_table)
  into v_stored, v_foreign using v_ids, p_user_id;
  if v_foreign then
    return null;
  end if;
  for c in
    select e.value from jsonb_array_elements(p_changes) with ordinality e (value, idx)
    where e.value ->> 'table' = p_table order by e.idx
  loop
    v_id := (c ->> 'id')::uuid::text;
    v_next := v_next || jsonb_build_object(v_id, coalesce(public.cmd_merge_row_change(
      nullif(case when v_next ? v_id then v_next -> v_id else v_stored -> v_id end, 'null'),
      c ->> 'op', public.cmd_snake_keys(coalesce(c -> 'row', c -> 'patch', '{}')),
      (c ->> 'clientTs')::timestamptz), 'null'));
    if c ->> 'op' = 'upsert' and v_base is null then
      v_base := public.cmd_row_defaults(p_table);
    end if;
  end loop;
  if p_table = 'ui_events' then
    v_owner := v_owner || jsonb_build_object('device_id', p_device_id);
  end if;
  return jsonb_build_object(
    'gone', (select coalesce(jsonb_agg(i), '[]') from unnest(v_ids) i
      where v_next -> i = 'null' and v_stored ? i),
    'rows', (select coalesce(jsonb_agg(coalesce(v_base, '{}') || (v_next -> i) || v_owner
        || jsonb_build_object(p_pk, i) order by n), '[]')
      from unnest(v_ids) with ordinality u (i, n) where v_next -> i <> 'null'));
end;
$$;

-- One statement per table: the folded rows in their list order (ORDER BY the position, so
-- closing the old workout precedes inserting the new one under workouts_active_idx); ON
-- CONFLICT DO UPDATE, never a delete and insert, so nothing cascades, and only of a row of
-- the same account (one of another account, inserted concurrently, refuses the command);
-- ui_events rows are inserted once, never updated.
create or replace function public.cmd_write_rows(p_table text, p_pk text, p_rows jsonb)
returns void
language plpgsql
as $$
declare
  v_cols text;
  v_vals text;
  v_set text;
  v_written integer;
begin
  select string_agg(format('%I', col), ', ' order by col),
      string_agg(format('x.%I', col), ', ' order by col),
      string_agg(format('%1$I = excluded.%1$I', col), ', ' order by col) filter (where col <> p_pk)
    into v_cols, v_vals, v_set
  from public.cmd_row_change_columns(p_table) where writable;
  execute format('insert into public.%1$I as t (%2$s) select %3$s
      from jsonb_array_elements($1) with ordinality e (r, n)
      cross join lateral jsonb_populate_record(null::public.%1$I, e.r) x
      order by e.n on conflict (%4$I) do %5$s',
    p_table, v_cols, v_vals, p_pk, case when p_table <> 'ui_events'
      then 'update set ' || v_set || ' where t.user_id = excluded.user_id' else 'nothing' end)
  using p_rows;
  get diagnostics v_written = row_count;
  if p_table <> 'ui_events' and v_written < jsonb_array_length(p_rows) then
    raise exception using errcode = 'check_violation',
      message = p_table || ': a row of another account';
  end if;
end;
$$;

-- Applies one command's row changes atomically: null, or the refusal. Malformed changes, a
-- table or op not listed, a column the table lacks, an id of another account and any data or
-- integrity error are invalid_payload; a second active workout is active_workout_exists.
create or replace function public.apply_row_changes(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_changes jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_folds jsonb := '{}';
  v_fold jsonb;
  v_constraint text;
  t record;
begin
  if jsonb_typeof(p_changes) is distinct from 'array' then
    return 'invalid_payload';
  end if;
  begin
    if exists (select 1 from jsonb_array_elements(p_changes) c
        where not public.cmd_row_change_valid(p_user_id, p_client_ts, c.value)) then
      return 'invalid_payload';
    end if;
    for t in select r.* from public.cmd_row_change_tables() r
      where r.tbl in (select c.value ->> 'table' from jsonb_array_elements(p_changes) c)
    loop
      v_fold := public.cmd_fold_row_changes(p_user_id, p_device_id, t.tbl, t.pk, p_changes);
      if v_fold is null then
        return 'invalid_payload';
      end if;
      v_folds := v_folds || jsonb_build_object(t.tbl, v_fold);
    end loop;
    for t in select r.* from public.cmd_row_change_tables() r
      where jsonb_array_length(v_folds #> array[r.tbl, 'gone']) > 0 order by r.rank desc, r.tbl
    loop
      execute format('delete from public.%I where %I = any ($1::uuid[]) and user_id = $2',
        t.tbl, t.pk)
      using array(select jsonb_array_elements_text(v_folds #> array[t.tbl, 'gone'])), p_user_id;
    end loop;
    for t in select r.* from public.cmd_row_change_tables() r
      where jsonb_array_length(v_folds #> array[r.tbl, 'rows']) > 0 order by r.rank, r.tbl
    loop
      perform public.cmd_write_rows(t.tbl, t.pk, v_folds #> array[t.tbl, 'rows']);
    end loop;
  exception
    when unique_violation then
      get stacked diagnostics v_constraint = constraint_name;
      return case when v_constraint = 'workouts_active_idx' then 'active_workout_exists'
        else 'invalid_payload' end;
    when data_exception or integrity_constraint_violation then
      return 'invalid_payload';
  end;
  return null;
end;
$$;

-- The per-command dispatcher of 0027, unchanged, under the name the follow-up drops.
alter function public.cmd_apply_kind(uuid, jsonb) rename to cmd_apply_kind_legacy;

-- An envelope without changes takes the legacy per-command path. With changes the kind is
-- audit only (a PascalCase name, as command_log holds it): the strict envelope (with the key
-- changes), then the row changes.
create or replace function public.cmd_apply_kind(p_user_id uuid, c jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not c ? 'changes' then
    return public.cmd_apply_kind_legacy(p_user_id, c);
  end if;
  if not (c ->> 'kind') ~ '^[A-Z][A-Za-z]{0,59}$'
      or not public.cmd_keys_valid(c, '{commandId,kind,clientTs,deviceId,source,priority,payload,changes}') then
    return 'invalid_payload';
  end if;
  return public.apply_row_changes(p_user_id, (c ->> 'deviceId')::uuid,
    (c ->> 'clientTs')::timestamptz, c -> 'changes');
end;
$$;

-- Only apply_commands is callable by clients (0020); the functions added here are not.
revoke all on function public.cmd_row_change_tables(), public.cmd_row_change_columns(text),
  public.cmd_row_fields_valid(text, jsonb, text),
  public.cmd_row_change_valid(uuid, timestamptz, jsonb),
  public.cmd_merge_row_change(jsonb, text, jsonb, timestamptz), public.cmd_row_defaults(text),
  public.cmd_fold_row_changes(uuid, uuid, text, text, jsonb),
  public.cmd_write_rows(text, text, jsonb), public.apply_row_changes(uuid, uuid, timestamptz, jsonb),
  public.cmd_apply_kind(uuid, jsonb) from public, anon, authenticated;
