-- 0026: apply_<kind> for set flags (MarkSetsNotDone, MarkSetsPending, SetSetType, SetRpe) and
-- notes (AddNote, EditNote, DeleteNote). Contract in 0016; same refusals as the shared appliers.

-- Sets of one card flip from p_from to p_to, all or none, checked in the payload's order.
create or replace function public.cmd_mark_sets(
  p_user_id uuid, p_client_ts timestamptz, p_payload jsonb, p_from text, p_to text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_card uuid;
  v_id text;
  s public.sets;
begin
  if not (public.cmd_keys_valid(p_payload, '{workoutExerciseId,setIds}')
      and public.cmd_distinct_ids(p_payload -> 'setIds'))
      or p_payload ->> 'workoutExerciseId' is null then
    return 'invalid_payload';
  end if;
  v_card := (p_payload ->> 'workoutExerciseId')::uuid;
  if not public.cmd_is_owned('public.workout_exercises', v_card, p_user_id) then
    return 'workout_exercise_not_found';
  end if;
  for v_id in select jsonb_array_elements_text(p_payload -> 'setIds') loop
    select * into s from public.sets where id = v_id::uuid and user_id = p_user_id;
    if s.id is null then
      return 'set_not_found';
    elsif s.workout_exercise_id <> v_card then
      return 'set_exercise_mismatch';
    elsif s.status <> p_from then
      return 'set_status_mismatch';
    end if;
  end loop;
  update public.sets set status = p_to, client_ts = greatest(client_ts, p_client_ts)
  where id in (select e::uuid from jsonb_array_elements_text(p_payload -> 'setIds') e);
  return null;
end;
$$;

create or replace function public.apply_mark_sets_not_done(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language sql
security definer
set search_path = public
as $$ select public.cmd_mark_sets(p_user_id, p_client_ts, p_payload, 'pending', 'not_done') $$;

create or replace function public.apply_mark_sets_pending(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language sql
security definer
set search_path = public
as $$ select public.cmd_mark_sets(p_user_id, p_client_ts, p_payload, 'not_done', 'pending') $$;

-- The warm-up toggle: type and its source change together.
create or replace function public.apply_set_set_type(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,setType,typeSource}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  update public.sets set set_type = p_payload ->> 'setType',
    type_source = p_payload ->> 'typeSource', client_ts = greatest(client_ts, p_client_ts)
  where id = (p_payload ->> 'setId')::uuid;
  return null;
end;
$$;

-- The RPE chip: RPE changes, null clears it.
create or replace function public.apply_set_rpe(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,rpe}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_patch_set((p_payload ->> 'setId')::uuid,
    jsonb_build_object('rpe', p_payload -> 'rpe'), p_client_ts);
  return null;
end;
$$;

-- A new note: its live workout, a free id, a card of that workout, a free slot (one workout
-- note, one note per card).
create or replace function public.apply_add_note(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.notes;
  v_card_workout uuid;
begin
  if not public.cmd_keys_valid(p_payload, '{noteId,workoutId,workoutExerciseId,text}') then
    return 'invalid_payload';
  end if;
  r := jsonb_populate_record(null::public.notes, public.cmd_snake_keys(p_payload));
  r.id := (p_payload ->> 'noteId')::uuid;
  if not exists (select 1 from public.workouts w
                 where w.id = r.workout_id and w.user_id = p_user_id and w.deleted_at is null) then
    return 'workout_not_found';
  end if;
  if exists (select 1 from public.notes n where n.id = r.id) then
    return 'note_exists';
  end if;
  if r.workout_exercise_id is not null then
    select c.workout_id into v_card_workout from public.workout_exercises c
    where c.id = r.workout_exercise_id and c.user_id = p_user_id;
    if v_card_workout is null then
      return 'workout_exercise_not_found';
    elsif v_card_workout <> r.workout_id then
      return 'workout_exercise_mismatch';
    end if;
  end if;
  if exists (select 1 from public.notes n where n.workout_id = r.workout_id
             and n.workout_exercise_id is not distinct from r.workout_exercise_id) then
    return 'note_slot_taken';
  end if;
  insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
  values (r.id, p_user_id, r.workout_id, r.workout_exercise_id, r.text, p_client_ts);
  return null;
end;
$$;

create or replace function public.apply_edit_note(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.cmd_keys_valid(p_payload, '{noteId,text}') or p_payload ->> 'noteId' is null then
    return 'invalid_payload';
  end if;
  if not public.cmd_is_owned('public.notes', (p_payload ->> 'noteId')::uuid, p_user_id) then
    return 'note_not_found';
  end if;
  update public.notes set text = p_payload ->> 'text', client_ts = greatest(client_ts, p_client_ts)
  where id = (p_payload ->> 'noteId')::uuid;
  return null;
end;
$$;

create or replace function public.apply_delete_note(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.cmd_keys_valid(p_payload, '{noteId}') or p_payload ->> 'noteId' is null then
    return 'invalid_payload';
  end if;
  if not public.cmd_is_owned('public.notes', (p_payload ->> 'noteId')::uuid, p_user_id) then
    return 'note_not_found';
  end if;
  delete from public.notes where id = (p_payload ->> 'noteId')::uuid;
  return null;
end;
$$;
