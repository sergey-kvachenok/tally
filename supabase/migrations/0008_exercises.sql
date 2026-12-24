-- 0008: the user's own exercises and their sets (requirements 2.3). The columns, types and checks are
-- rendered from the stored row schemas (ROW_SCHEMAS, ROW_RULES in packages/shared); the SQL after the
-- blocks adds the keys, the references, the server's clocks and the access of clients. A set names its
-- exercise together with the account, so it cannot name another account's (decisions/data-model.md,
-- "References stay inside one account"), and goes with its exercise. An exercise names its own group the
-- same way; the group is never deleted.

-- generated:begin exercises (generated; never edit by hand)
create table public.exercises (
  id uuid not null,
  user_id uuid not null,
  name text not null constraint exercises_name_check check (pg_catalog.char_length(name) <= 60 and pg_catalog.btrim(name, E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''),
  type text not null constraint exercises_type_check check (type in ('weight_reps', 'bodyweight', 'time', 'cardio')),
  muscle_group text constraint exercises_muscle_group_check check (muscle_group in ('chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms', 'core', 'quads', 'hamstrings', 'glutes', 'calves')),
  own_group_id uuid,
  records_distance boolean not null,
  records_time boolean not null,
  records_reps boolean not null,
  equipment text constraint exercises_equipment_check check (equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'kettlebell')),
  own_equipment text constraint exercises_own_equipment_check check (pg_catalog.char_length(own_equipment) <= 24 and pg_catalog.btrim(own_equipment, E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''),
  uses_own_equipment boolean not null,
  weight_unit text constraint exercises_weight_unit_check check (weight_unit in ('kg', 'lb')),
  weight_step numeric constraint exercises_weight_step_check check (weight_step between 0.01 and 110 and weight_step = pg_catalog.round(weight_step, 2)),
  own_weight_step numeric constraint exercises_own_weight_step_check check (own_weight_step between 0.01 and 110 and own_weight_step = pg_catalog.round(own_weight_step, 2)),
  uses_own_weight_step boolean not null,
  weight_step_unit text constraint exercises_weight_step_unit_check check (weight_step_unit in ('kg', 'lb')),
  distance_unit text constraint exercises_distance_unit_check check (distance_unit in ('km', 'mi')),
  timer_mode text constraint exercises_timer_mode_check check (timer_mode in ('planned', 'until_stopped')),
  rest_sec integer constraint exercises_rest_sec_check check (rest_sec = 0 or rest_sec >= 5),
  note text constraint exercises_note_check check (pg_catalog.char_length(note) <= 2000 and pg_catalog.btrim(note, E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''),
  client_ts timestamptz not null constraint exercises_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint exercises_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint exercises_created_at_check check (created_at is not distinct from public.stored_instant(created_at)),
  constraint exercises_muscle_group_own_group_id_check check (muscle_group is null or own_group_id is null),
  constraint exercises_uses_own_equipment_own_equipment_check check (not uses_own_equipment or own_equipment is not null),
  constraint exercises_uses_own_equipment_equipment_check check (not uses_own_equipment or equipment is null),
  constraint exercises_uses_own_weight_step_own_weight_step_check check (not uses_own_weight_step or own_weight_step is not null),
  constraint exercises_uses_own_weight_step_weight_step_check check (not uses_own_weight_step or weight_step is null),
  constraint exercises_weight_step_weight_step_unit_check check (weight_step is null or weight_step_unit is not null),
  constraint exercises_own_weight_step_weight_step_unit_check check (own_weight_step is null or weight_step_unit is not null)
);
-- generated:end exercises

-- generated:begin exercise_sets (generated; never edit by hand)
create table public.exercise_sets (
  id uuid not null,
  user_id uuid not null,
  exercise_id uuid not null,
  position integer not null constraint exercise_sets_position_check check (position between 0 and 49),
  weight numeric constraint exercise_sets_weight_check check (weight between -660 and 2205 and weight = pg_catalog.round(weight, 2)),
  weight_unit text constraint exercise_sets_weight_unit_check check (weight_unit in ('kg', 'lb')),
  distance numeric constraint exercise_sets_distance_check check (distance between 0 and 1000 and distance = pg_catalog.round(distance, 2)),
  distance_unit text constraint exercise_sets_distance_unit_check check (distance_unit in ('km', 'mi')),
  reps integer constraint exercise_sets_reps_check check (reps between 1 and 9999),
  time_sec integer constraint exercise_sets_time_sec_check check (time_sec between 5 and 86400),
  is_customized boolean not null,
  client_ts timestamptz not null constraint exercise_sets_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint exercise_sets_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint exercise_sets_created_at_check check (created_at is not distinct from public.stored_instant(created_at)),
  constraint exercise_sets_weight_weight_unit_check check (weight is null or weight_unit is not null),
  constraint exercise_sets_weight_unit_weight_check check (weight_unit is null or weight is not null),
  constraint exercise_sets_distance_distance_unit_check check (distance is null or distance_unit is not null),
  constraint exercise_sets_distance_unit_distance_check check (distance_unit is null or distance is not null)
);
-- generated:end exercise_sets

alter table public.exercises
  add constraint exercises_pkey primary key (id),
  add constraint exercises_id_user_id_key unique (id, user_id),
  add constraint exercises_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint exercises_own_group_id_fkey
    foreign key (own_group_id, user_id) references public.own_groups (id, user_id);
create index exercises_user_id_own_group_id_idx on public.exercises (user_id, own_group_id);

alter table public.exercise_sets
  add constraint exercise_sets_pkey primary key (id),
  add constraint exercise_sets_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint exercise_sets_exercise_id_fkey
    foreign key (exercise_id, user_id) references public.exercises (id, user_id) on delete cascade;
create index exercise_sets_user_id_exercise_id_idx on public.exercise_sets (user_id, exercise_id);

select public.add_server_clocks('public.exercises');
select public.add_server_clocks('public.exercise_sets');
select public.add_owner_policies('public.exercises');
select public.add_owner_policies('public.exercise_sets');
