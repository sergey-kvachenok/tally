-- 0011: the workouts, the exercises in them (the cards) and their sets (requirements 3.2, 5). The
-- columns, types and checks are rendered from the stored row schemas (ROW_SCHEMAS, ROW_RULES in
-- packages/shared); the SQL after the blocks adds the keys, the references, the server's clocks and the
-- access of clients. A card goes with its workout and a set with its card. A card names an own exercise
-- together with the account, and that key does not cascade: an exercise a card names cannot be deleted
-- alone (decisions/data-model.md, "Deletes"). The key to the catalog is plain, since the catalog is
-- shared reference data.

-- generated:begin workouts (generated; never edit by hand)
create table public.workouts (
  id uuid not null,
  user_id uuid not null,
  started_at timestamptz not null constraint workouts_started_at_check check (started_at is not distinct from public.stored_instant(started_at)),
  finished_at timestamptz constraint workouts_finished_at_check check (finished_at is not distinct from public.stored_instant(finished_at)),
  client_ts timestamptz not null constraint workouts_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint workouts_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint workouts_created_at_check check (created_at is not distinct from public.stored_instant(created_at))
);
-- generated:end workouts

-- generated:begin workout_exercises (generated; never edit by hand)
create table public.workout_exercises (
  id uuid not null,
  user_id uuid not null,
  workout_id uuid not null,
  position integer not null constraint workout_exercises_position_check check (position between 0 and 2147483647),
  exercise_slug text,
  exercise_id uuid,
  type text not null constraint workout_exercises_type_check check (type in ('weight_reps', 'bodyweight', 'time', 'cardio')),
  records_distance boolean not null,
  records_time boolean not null,
  records_reps boolean not null,
  weight_unit text not null constraint workout_exercises_weight_unit_check check (weight_unit in ('kg', 'lb')),
  distance_unit text not null constraint workout_exercises_distance_unit_check check (distance_unit in ('km', 'mi')),
  weight_step numeric not null constraint workout_exercises_weight_step_check check (weight_step between 0.01 and 110 and weight_step = pg_catalog.round(weight_step, 2)),
  own_weight_step numeric constraint workout_exercises_own_weight_step_check check (own_weight_step between 0.01 and 110 and own_weight_step = pg_catalog.round(own_weight_step, 2)),
  uses_own_weight_step boolean not null,
  client_ts timestamptz not null constraint workout_exercises_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint workout_exercises_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint workout_exercises_created_at_check check (created_at is not distinct from public.stored_instant(created_at)),
  constraint workout_exercises_exercise_slug_exercise_id_check check (pg_catalog.num_nonnulls(exercise_slug, exercise_id) = 1),
  constraint workout_exercises_uses_own_weight_step_own_weight_step_check check (not uses_own_weight_step or own_weight_step is not null)
);
-- generated:end workout_exercises

-- generated:begin workout_sets (generated; never edit by hand)
create table public.workout_sets (
  id uuid not null,
  user_id uuid not null,
  workout_exercise_id uuid not null,
  position integer not null constraint workout_sets_position_check check (position between 0 and 49),
  weight numeric constraint workout_sets_weight_check check (weight between -660 and 2205 and weight = pg_catalog.round(weight, 2)),
  distance numeric constraint workout_sets_distance_check check (distance between 0 and 1000 and distance = pg_catalog.round(distance, 2)),
  reps integer constraint workout_sets_reps_check check (reps between 1 and 9999),
  time_sec integer constraint workout_sets_time_sec_check check (time_sec between 5 and 86400),
  done_at timestamptz constraint workout_sets_done_at_check check (done_at is not distinct from public.stored_instant(done_at)),
  client_ts timestamptz not null constraint workout_sets_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint workout_sets_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint workout_sets_created_at_check check (created_at is not distinct from public.stored_instant(created_at))
);
-- generated:end workout_sets

alter table public.workouts
  add constraint workouts_pkey primary key (id),
  add constraint workouts_id_user_id_key unique (id, user_id),
  add constraint workouts_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade;
-- An account has at most one running workout. The write path answers a second one with a refusal of its
-- own, by the name of this index (0005_write_path.sql).
create unique index workouts_active_idx on public.workouts (user_id) where finished_at is null;

alter table public.workout_exercises
  add constraint workout_exercises_pkey primary key (id),
  add constraint workout_exercises_id_user_id_key unique (id, user_id),
  add constraint workout_exercises_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint workout_exercises_workout_id_fkey
    foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade,
  add constraint workout_exercises_exercise_id_fkey
    foreign key (exercise_id, user_id) references public.exercises (id, user_id),
  add constraint workout_exercises_exercise_slug_fkey
    foreign key (exercise_slug) references public.catalog_exercises (slug);
create index workout_exercises_user_id_workout_id_idx
  on public.workout_exercises (user_id, workout_id);
create index workout_exercises_user_id_exercise_id_idx
  on public.workout_exercises (user_id, exercise_id);

alter table public.workout_sets
  add constraint workout_sets_pkey primary key (id),
  add constraint workout_sets_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint workout_sets_workout_exercise_id_fkey
    foreign key (workout_exercise_id, user_id)
    references public.workout_exercises (id, user_id) on delete cascade;
create index workout_sets_user_id_workout_exercise_id_idx
  on public.workout_sets (user_id, workout_exercise_id);

select public.add_server_clocks('public.workouts');
select public.add_server_clocks('public.workout_exercises');
select public.add_server_clocks('public.workout_sets');
select public.add_owner_policies('public.workouts');
select public.add_owner_policies('public.workout_exercises');
select public.add_owner_policies('public.workout_sets');
