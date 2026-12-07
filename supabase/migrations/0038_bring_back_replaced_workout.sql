-- 0038: forward-only over 0036. "Undo" of "Start new" brings the replaced workout back: the
-- inverse DiscardWorkout carries it whole (`replaced`: start fields, cards with sets and notes,
-- workout notes, the phone's draft, which the server ignores). The workout runs again on the
-- undoing device: made again, or reopened when it is there; rows another device wrote stay,
-- missing cards enter after its cards, a taken set number moves the set last
-- (decisions/commands.md).

-- replacedWorkoutSchema, strict.
create or replace function public.cmd_replaced_workout_valid(r jsonb)
returns boolean
language sql
immutable
as $$
  select public.cmd_keys_valid(r, '{workoutId,workout,cards,notes,draft}')
    and public.cmd_keys_valid(r -> 'workout',
      '{templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}')
    and jsonb_typeof(r -> 'cards') = 'array'
    and not exists (select 1 from jsonb_array_elements(r -> 'cards') c
                    where not (jsonb_typeof(c) = 'object' and c ? 'replacedFromExerciseId'
                      and public.cmd_card_content_valid(c - 'replacedFromExerciseId')))
    and jsonb_typeof(r -> 'notes') = 'array'
    and not exists (select 1 from jsonb_array_elements(r -> 'notes') n
                    where not public.cmd_keys_valid(n, '{noteId,text}'))
    and (jsonb_typeof(r -> 'draft') = 'null' or public.cmd_keys_valid(r -> 'draft',
      '{workoutExerciseId,setId,weightKg,reps,seconds,distanceM,rpe,inputUnit,inputValue}'));
$$;

-- bringBackReplaced's refusals, before anything is written: another running workout, the
-- workout in the trash, a card now in another workout, an exercise gone.
create or replace function public.cmd_replaced_refusal(p_user_id uuid, p_discarded uuid, r jsonb)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid := (r ->> 'workoutId')::uuid;
  w public.workouts;
  c jsonb;
  v_card_workout uuid;
begin
  if exists (select 1 from public.workouts a where a.user_id = p_user_id
             and a.finished_at is null and a.deleted_at is null
             and a.id <> v_id and a.id <> p_discarded) then
    return 'active_workout_exists';
  end if;
  select * into w from public.workouts where id = v_id;
  if w.id is not null and (w.user_id <> p_user_id or w.deleted_at is not null) then
    return 'workout_not_found';
  end if;
  for c in select e.value from jsonb_array_elements(r -> 'cards') with ordinality e (value, idx)
           order by e.idx loop
    v_card_workout := (select x.workout_id from public.workout_exercises x
                       where x.id = (c ->> 'workoutExerciseId')::uuid);
    if v_card_workout is not null and v_card_workout <> v_id then
      return 'workout_exercise_mismatch';
    elsif v_card_workout is null and (
        public.cmd_live_exercise(p_user_id, (c ->> 'exerciseId')::uuid) is null
        or (c ->> 'replacedFromExerciseId' is not null and
            public.cmd_live_exercise(p_user_id, (c ->> 'replacedFromExerciseId')::uuid) is null)) then
      return 'exercise_not_found';
    end if;
  end loop;
  return null;
end;
$$;

-- The sets and note of one snapshot card the database lacks.
create or replace function public.cmd_bring_back_card_rows(
  p_user_id uuid, p_workout_id uuid, c jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_card uuid := (c ->> 'workoutExerciseId')::uuid;
  s jsonb;
  v_set_no integer;
begin
  for s in select e.value from jsonb_array_elements(c -> 'sets') with ordinality e (value, idx)
           order by e.idx loop
    if not exists (select 1 from public.sets x where x.id = (s ->> 'id')::uuid) then
      v_set_no := (s ->> 'setNo')::integer;
      if exists (select 1 from public.sets x where x.workout_exercise_id = v_card and x.set_no = v_set_no) then
        select max(x.set_no) + 1 into v_set_no from public.sets x where x.workout_exercise_id = v_card;
      end if;
      perform public.cmd_insert_set(p_user_id,
        s || jsonb_build_object('workoutExerciseId', v_card, 'setNo', v_set_no), p_client_ts);
    end if;
  end loop;
  if jsonb_typeof(c -> 'note') = 'object'
      and not exists (select 1 from public.notes x where x.id = (c -> 'note' ->> 'noteId')::uuid) then
    insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
    values ((c -> 'note' ->> 'noteId')::uuid, p_user_id, p_workout_id, v_card,
      c -> 'note' ->> 'text', p_client_ts);
  end if;
end;
$$;

-- bringBackReplaced: the workout runs again on this device with what the snapshot has and
-- the database lacks. The caller checked cmd_replaced_refusal.
create or replace function public.cmd_bring_back_replaced(
  p_user_id uuid, p_device_id uuid, r jsonb, p_client_ts timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := (r ->> 'workoutId')::uuid;
  n public.workouts;
  c jsonb;
begin
  if exists (select 1 from public.workouts w where w.id = v_id) then
    update public.workouts
      set finished_at = null, finish_kind = null, client_ts = greatest(client_ts, p_client_ts)
      where id = v_id and finished_at is not null;
  else
    n := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(r -> 'workout'));
    insert into public.workouts (id, user_id, template_id, template_version_id,
      program_round_item_id, started_at, default_rest_sec, display_unit, active_device_id, client_ts)
    values (v_id, p_user_id, n.template_id, n.template_version_id, n.program_round_item_id,
      n.started_at, n.default_rest_sec, n.display_unit, p_device_id, p_client_ts);
  end if;
  for c in select e.value from jsonb_array_elements(r -> 'cards') with ordinality e (value, idx)
           order by e.idx loop
    if not exists (select 1 from public.workout_exercises x
                   where x.id = (c ->> 'workoutExerciseId')::uuid) then
      perform public.cmd_insert_card(p_user_id, c - 'sets' - 'note', v_id,
        (select count(*) from public.workout_exercises x where x.workout_id = v_id)::integer,
        public.cmd_live_exercise(p_user_id, (c ->> 'exerciseId')::uuid),
        public.cmd_live_exercise(p_user_id, (c ->> 'replacedFromExerciseId')::uuid), p_client_ts);
    end if;
    perform public.cmd_bring_back_card_rows(p_user_id, v_id, c, p_client_ts);
  end loop;
  insert into public.notes (id, user_id, workout_id, workout_exercise_id, text, client_ts)
  select (x ->> 'noteId')::uuid, p_user_id, v_id, null, x ->> 'text', p_client_ts
  from jsonb_array_elements(r -> 'notes') x
  where not exists (select 1 from public.notes o where o.id = (x ->> 'noteId')::uuid);
end;
$$;
