-- 0032: forward-only over 0020 / 0029. A second library row's fields reach the live row by LWW;
-- clients never write merged_into themselves; batches of one user apply one after another.

-- UpsertExercise (0029) plus LWW: a new row merged into the caller's live row of the same
-- catalog exercise writes its fields to the live row when it is the later write (client_ts).
create or replace function public.apply_upsert_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.user_exercises;
  e public.user_exercises;
begin
  if not public.cmd_keys_valid(p_payload, '{exerciseId,catalogId,name,type,equipment,stepKg,stepLb,displayUnit,perSide,progressionEnabled,description}') then
    return 'invalid_payload';
  end if;
  perform public.cmd_check_scale(p_payload, '{stepKg,stepLb}', 2);
  r := jsonb_populate_record(null::public.user_exercises, public.cmd_snake_keys(p_payload));
  r.id := (p_payload ->> 'exerciseId')::uuid;
  select * into e from public.user_exercises where id = r.id and user_id = p_user_id;
  if e.id is not null then
    if e.catalog_id is distinct from r.catalog_id then
      return 'exercise_catalog_changed';
    end if;
    update public.user_exercises set name = r.name, type = r.type, equipment = r.equipment,
      step_kg = r.step_kg, step_lb = r.step_lb, display_unit = r.display_unit,
      per_side = r.per_side, progression_enabled = r.progression_enabled,
      description = r.description, client_ts = greatest(client_ts, p_client_ts)
    where id = coalesce(e.merged_into, e.id);
    return null;
  end if;
  if r.catalog_id is not null then
    if not exists (select 1 from public.catalog_exercises x where x.id = r.catalog_id) then
      return 'catalog_exercise_not_found';
    end if;
    select x.id into r.merged_into from public.user_exercises x
    where x.user_id = p_user_id and x.catalog_id = r.catalog_id and x.merged_into is null
    order by x.id limit 1;
  end if;
  if r.merged_into is not null then
    update public.user_exercises set name = r.name, type = r.type, equipment = r.equipment,
      step_kg = r.step_kg, step_lb = r.step_lb, display_unit = r.display_unit,
      per_side = r.per_side, progression_enabled = r.progression_enabled,
      description = r.description, client_ts = p_client_ts
    where id = r.merged_into and client_ts < p_client_ts;
  end if;
  insert into public.user_exercises (id, user_id, catalog_id, name, type, equipment, step_kg,
    step_lb, display_unit, per_side, progression_enabled, description, merged_into, client_ts)
  values (r.id, p_user_id, r.catalog_id, r.name, r.type, r.equipment, r.step_kg, r.step_lb,
    r.display_unit, r.per_side, r.progression_enabled, r.description, r.merged_into, p_client_ts);
  return null;
end;
$$;

-- merged_into is written only by the command layer (security definer functions run as their
-- owner): a client writing it directly through RLS could point a card at any row.
create or replace function public.user_exercises_merge_guard()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon')
      and new.merged_into is distinct from (case when tg_op = 'UPDATE' then old.merged_into end) then
    raise exception using errcode = 'insufficient_privilege',
      message = 'merged_into is written by commands only';
  end if;
  return new;
end;
$$;
revoke all on function public.user_exercises_merge_guard() from public, anon, authenticated;
create trigger user_exercises_merge_guard before insert or update on public.user_exercises
  for each row execute function public.user_exercises_merge_guard();

-- The advisory lock key of one user's batches.
create or replace function public.cmd_user_lock_key(p_user_id uuid)
returns bigint
language sql
immutable
as $$ select hashtextextended('apply_commands:' || p_user_id::text, 0) $$;
revoke all on function public.cmd_user_lock_key(uuid) from public, anon, authenticated;

-- apply_commands (0020) taking the user's lock first: two batches of one user (two phones,
-- a retry racing a send) never interleave their reads and writes (positions, merged rows).
create or replace function public.apply_commands(p_commands jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_results jsonb := '[]';
  c jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = 'insufficient_privilege', message = 'not_authenticated';
  end if;
  if not public.is_active_user(v_user_id) then
    raise exception using errcode = 'insufficient_privilege', message = 'user_not_active';
  end if;
  if jsonb_typeof(p_commands) is distinct from 'array' then
    raise exception using errcode = 'invalid_parameter_value', message = 'invalid_batch';
  end if;
  if jsonb_array_length(p_commands) > public.cmd_max_batch() then
    raise exception using errcode = 'invalid_parameter_value', message = 'batch_too_large';
  end if;
  perform pg_advisory_xact_lock(public.cmd_user_lock_key(v_user_id));
  for c in
    select e.value from jsonb_array_elements(p_commands) with ordinality e (value, idx)
    order by public.cmd_try_timestamptz(e.value ->> 'clientTs') nulls first, e.idx
  loop
    v_results := v_results || jsonb_build_array(public.cmd_apply_one(v_user_id, c));
  end loop;
  return jsonb_build_object('results', v_results);
end;
$$;

-- Only apply_commands is callable by clients (0020); repeated for the functions added since.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (p.proname like 'apply\_%' or p.proname like 'cmd\_%')
      and p.proname <> 'apply_commands'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end;
$$;
