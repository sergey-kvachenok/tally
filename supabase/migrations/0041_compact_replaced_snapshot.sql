-- 0041: forward-only over 0038 / 0039. The snapshot "Undo" of "Start new" carries fits one
-- envelope (decisions/commands.md): `replaced` is {kind: reopen, workoutId} for a workout the
-- start finished (reopened, nothing else written) or {kind: restore, ...} for one it deleted:
-- start fields, cards' own fields, pending sets as plans, notes, the phone's draft (ignored
-- here). The workout made again names only the caller's template, version and round item; a
-- snapshot note lands only where the card or workout has none; reopening hands the workout to
-- the undoing device. Ids repeat nowhere, a workout has one note, `replaced` is never the
-- discarded workout.

-- replacedWorkoutSchema, strict, with its refinements.
create or replace function public.cmd_replaced_workout_valid(r jsonb)
returns boolean
language plpgsql
immutable
as $$
begin
  if r ->> 'kind' = 'reopen' then
    return public.cmd_keys_valid(r, '{kind,workoutId}');
  end if;
  if not (r ->> 'kind' = 'restore'
      and public.cmd_keys_valid(r, '{kind,workoutId,workout,cards,notes,draft}')
      and public.cmd_keys_valid(r -> 'workout',
        '{templateId,templateVersionId,programRoundItemId,startedAt,defaultRestSec,displayUnit}')
      and jsonb_typeof(r -> 'cards') = 'array' and jsonb_typeof(r -> 'notes') = 'array'
      and jsonb_array_length(r -> 'notes') <= 1
      and (jsonb_typeof(r -> 'draft') = 'null' or public.cmd_keys_valid(r -> 'draft',
        '{workoutExerciseId,setId,weightKg,reps,seconds,distanceM,rpe,inputUnit,inputValue}'))) then
    return false;
  end if;
  if exists (select 1 from jsonb_array_elements(r -> 'cards') c
             where not (public.cmd_keys_valid(c, '{workoutExerciseId,exerciseId,plannedPosition,status,skipReason,skippedAt,restSec,supersetGroupId,replacedFromExerciseId,sets,note}')
               and jsonb_typeof(c -> 'sets') = 'array'
               and (jsonb_typeof(c -> 'note') = 'null' or public.cmd_keys_valid(c -> 'note', '{noteId,text}'))))
      or exists (select 1 from jsonb_array_elements(r -> 'cards') c, jsonb_array_elements(c -> 'sets') s
                 where not public.cmd_keys_valid(s, '{id,setNo,roundNo,setType,typeSource,inputUnit,plannedWeightKg,plannedReps,plannedSeconds,plannedRestSec}'))
      or exists (select 1 from jsonb_array_elements(r -> 'notes') n
                 where not public.cmd_keys_valid(n, '{noteId,text}')) then
    return false;
  end if;
  return (select count(distinct c ->> 'workoutExerciseId') = count(*)
          from jsonb_array_elements(r -> 'cards') c)
    and (select count(distinct s ->> 'id') = count(*)
         from jsonb_array_elements(r -> 'cards') c, jsonb_array_elements(c -> 'sets') s)
    and (select count(distinct n ->> 'noteId') = count(*) from (
           select c -> 'note' as n from jsonb_array_elements(r -> 'cards') c
           where jsonb_typeof(c -> 'note') = 'object'
           union all select n from jsonb_array_elements(r -> 'notes') n) notes);
end;
$$;

-- bringBackReplaced's refusals, before anything is written: another running workout, the
-- workout gone (reopen) or in the trash, a template, version or round item not the caller's
-- (a workout made again), a card now in another workout, an exercise gone.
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
  n public.workouts;
  c jsonb;
  v_card_workout uuid;
begin
  if exists (select 1 from public.workouts a where a.user_id = p_user_id
             and a.finished_at is null and a.deleted_at is null
             and a.id <> v_id and a.id <> p_discarded) then
    return 'active_workout_exists';
  end if;
  select * into w from public.workouts where id = v_id;
  if (w.id is null and r ->> 'kind' = 'reopen')
      or (w.id is not null and (w.user_id <> p_user_id or w.deleted_at is not null)) then
    return 'workout_not_found';
  elsif r ->> 'kind' = 'reopen' then
    return null;
  end if;
  n := jsonb_populate_record(null::public.workouts, public.cmd_snake_keys(r -> 'workout'));
  if w.id is null and not (public.cmd_is_owned('public.templates', n.template_id, p_user_id)
      and public.cmd_is_owned('public.template_versions', n.template_version_id, p_user_id)
      and public.cmd_is_owned('public.program_round_items', n.program_round_item_id, p_user_id)) then
    return 'invalid_payload';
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
