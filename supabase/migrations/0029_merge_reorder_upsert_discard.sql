-- 0029: the rest of the merge rules of 0028 (ReorderExercise, UpsertExercise) and the explicit
-- note delete of DiscardWorkout, forward-only over 0016 / 0025 / 0027.

-- The cards `order` names first, in that order; the cards it does not name follow in their
-- own order; ids the workout does not have are ignored. Positions become 0..n-1.
create or replace function public.apply_reorder_exercise(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workout uuid;
  v_order jsonb := p_payload -> 'order';
begin
  if not (public.cmd_keys_valid(p_payload, '{workoutId,order,source}')
      and public.cmd_distinct_ids(v_order)
      and coalesce(p_payload ->> 'source' in ('manual', 'auto'), false)) then
    return 'invalid_payload';
  end if;
  v_workout := (p_payload ->> 'workoutId')::uuid;
  if not exists (select 1 from public.workouts w
                 where w.id = v_workout and w.user_id = p_user_id and w.deleted_at is null) then
    return 'workout_not_found';
  end if;
  update public.workout_exercises c
  set position = x.pos, client_ts = greatest(c.client_ts, p_client_ts)
  from (
    select k.id,
      (row_number() over (order by o.ord is null, o.ord, k.position, k.id) - 1)::integer as pos
    from public.workout_exercises k
    left join jsonb_array_elements_text(v_order) with ordinality o(id, ord) on o.id::uuid = k.id
    where k.workout_id = v_workout
  ) x
  where c.id = x.id and c.position <> x.pos;
  return null;
end;
$$;

-- Create or replace the editable fields. A new row of a catalog exercise the caller already
-- has a live row for is kept merged into it; an edit of a merged row changes the live row.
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
    where x.user_id = p_user_id and x.catalog_id = r.catalog_id and x.merged_into is null;
  end if;
  insert into public.user_exercises (id, user_id, catalog_id, name, type, equipment, step_kg,
    step_lb, display_unit, per_side, progression_enabled, description, merged_into, client_ts)
  values (r.id, p_user_id, r.catalog_id, r.name, r.type, r.equipment, r.step_kg, r.step_lb,
    r.display_unit, r.per_side, r.progression_enabled, r.description, r.merged_into, p_client_ts);
  return null;
end;
$$;

-- "Start new": as 0016, and the workout's notes are deleted explicitly like the shared
-- applier lists them (the cascade would do it; the phone has no cascades).
create or replace function public.apply_discard_workout(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{workoutId}') then
    return 'invalid_payload';
  end if;
  v_id := (p_payload ->> 'workoutId')::uuid;
  v_refusal := public.cmd_open_workout_refusal(p_user_id, v_id);
  if v_refusal is not null then
    return v_refusal;
  end if;
  if exists (select 1 from public.sets s
             join public.workout_exercises c on c.id = s.workout_exercise_id
             where c.workout_id = v_id and s.status = 'done') then
    return 'workout_has_done_sets';
  end if;
  delete from public.notes n where n.workout_id = v_id;
  delete from public.sets s using public.workout_exercises c
    where c.id = s.workout_exercise_id and c.workout_id = v_id;
  delete from public.workout_exercises c where c.workout_id = v_id;
  delete from public.workouts w where w.id = v_id;
  return null;
end;
$$;

revoke all on function public.cmd_live_exercise(uuid, uuid) from public, anon, authenticated;
