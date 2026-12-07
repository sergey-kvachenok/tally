-- 0008: sets, notes, body weight. A set stores only external weight in kg (bodyweight type:
-- the add-on, negative = assistance); body weight lives in its own journal. Rest timing
-- (requirements "Rest does not start a set by itself"): start (optional), tick, planned and actual
-- rest, overrun. Drop sets exist in the schema only.

create table public.sets (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  set_no integer not null check (set_no > 0),
  round_no integer check (round_no is null or round_no > 0),
  set_type text not null default 'work' check (set_type in ('work', 'warmup', 'drop')),
  type_source text not null default 'auto' check (type_source in ('auto', 'manual', 'template')),
  status text not null default 'pending' check (status in ('pending', 'done', 'not_done')),
  weight_kg numeric(7, 2),
  reps integer check (reps is null or reps >= 0),
  seconds integer check (seconds is null or seconds >= 0),
  distance_m numeric(8, 1) check (distance_m is null or distance_m >= 0),
  rpe numeric(3, 1) check (rpe is null or (rpe between 1 and 10 and (rpe * 2) = floor(rpe * 2))),
  input_unit text not null check (input_unit in ('kg', 'lb')),
  input_value numeric(7, 2),
  planned_weight_kg numeric(7, 2),
  planned_reps integer check (planned_reps is null or planned_reps >= 0),
  planned_seconds integer check (planned_seconds is null or planned_seconds >= 0),
  started_at timestamptz,
  done_at timestamptz,
  planned_rest_sec integer check (planned_rest_sec is null or planned_rest_sec >= 0),
  actual_rest_sec integer check (actual_rest_sec is null or actual_rest_sec >= 0),
  rest_overrun_sec integer generated always as (
    greatest(coalesce(actual_rest_sec, 0) - coalesce(planned_rest_sec, 0), 0)
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  unique (workout_exercise_id, set_no),
  constraint sets_done_has_time check (status <> 'done' or done_at is not null),
  constraint sets_start_before_done check (
    started_at is null or done_at is null or started_at <= done_at
  )
);
-- Placeholder and stats lookups walk sets of one workout exercise in order.
create index sets_done_idx on public.sets (workout_exercise_id, set_no) where status = 'done';
select public.add_updated_at_trigger('sets');
select public.add_owner_policies('sets');

-- Two kinds of note: workout (workout_exercise_id null, one per workout) and exercise in a
-- workout. Free text; the "Notes" screen lists all of them newest first.
create table public.notes (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  workout_exercise_id uuid references public.workout_exercises (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
create unique index notes_workout_note_idx
  on public.notes (workout_id) where workout_exercise_id is null;
create unique index notes_exercise_note_idx
  on public.notes (workout_exercise_id) where workout_exercise_id is not null;
create index notes_user_idx on public.notes (user_id, created_at desc);
select public.add_updated_at_trigger('notes');
select public.add_owner_policies('notes');

create table public.body_weight_entries (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  measured_at timestamptz not null,
  weight_kg numeric(5, 2) not null check (weight_kg > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
create index body_weight_entries_user_idx on public.body_weight_entries (user_id, measured_at desc);
select public.add_updated_at_trigger('body_weight_entries');
select public.add_owner_policies('body_weight_entries');
