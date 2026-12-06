-- 0007: workouts, superset groups, exercises in a workout, pauses. One active workout per
-- account; deleted_at is the 30-day trash; the card order is the actual order (position).

create table public.workouts (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  template_id uuid references public.templates (id),
  template_version_id uuid references public.template_versions (id),
  program_round_item_id uuid references public.program_round_items (id) on delete set null,
  started_at timestamptz not null,
  finished_at timestamptz,
  finish_kind text check (finish_kind is null or finish_kind in ('manual', 'auto')),
  default_rest_sec integer not null check (default_rest_sec > 0),
  display_unit text not null check (display_unit in ('kg', 'lb')),
  active_device_id uuid references public.devices (id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  constraint workouts_finish_pair check ((finished_at is null) = (finish_kind is null)),
  constraint workouts_finish_order check (finished_at is null or finished_at >= started_at)
);
-- The active workout is the one not finished and not in the trash: at most one per user.
create unique index workouts_active_idx
  on public.workouts (user_id) where finished_at is null and deleted_at is null;
-- History and calendar.
create index workouts_user_started_idx
  on public.workouts (user_id, started_at desc) where deleted_at is null;
-- Placeholder context: same template, latest first.
create index workouts_template_idx
  on public.workouts (user_id, template_id, started_at desc) where deleted_at is null;
create index workouts_round_item_idx on public.workouts (program_round_item_id);
select public.add_updated_at_trigger('workouts');
select public.add_owner_policies('workouts');

-- A done round item points at its workout; added here because workouts come later than 0006.
alter table public.program_round_items
  add column workout_id uuid references public.workouts (id) on delete set null;

create table public.workout_superset_groups (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  rounds integer not null check (rounds > 0),
  inner_rest_sec integer not null default 0 check (inner_rest_sec >= 0),
  rest_after_round_sec integer check (rest_after_round_sec is null or rest_after_round_sec > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
create index workout_superset_groups_workout_idx on public.workout_superset_groups (workout_id);
select public.add_updated_at_trigger('workout_superset_groups');
select public.add_owner_policies('workout_superset_groups');

-- position = actual order (moves on the first tick); planned_position = order at start.
create table public.workout_exercises (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.user_exercises (id),
  position integer not null check (position >= 0),
  planned_position integer check (planned_position is null or planned_position >= 0),
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  skip_reason text check (skip_reason is null or skip_reason in ('busy', 'pain', 'no_time')),
  skipped_at timestamptz,
  rest_sec integer check (rest_sec is null or rest_sec > 0),
  superset_group_id uuid references public.workout_superset_groups (id) on delete set null,
  replaced_from_exercise_id uuid references public.user_exercises (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  constraint workout_exercises_skip_reason_only_when_skipped check (
    status = 'skipped' or (skip_reason is null and skipped_at is null)
  )
);
create index workout_exercises_workout_idx on public.workout_exercises (workout_id, position);
-- Placeholder lookup: all sessions of an exercise (joined to workouts for template + date).
create index workout_exercises_exercise_idx on public.workout_exercises (user_id, exercise_id, workout_id);
select public.add_updated_at_trigger('workout_exercises');
select public.add_owner_policies('workout_exercises');

-- Every pause is kept: net time = total time minus pauses; a pause blocks auto-finish.
create table public.workout_pauses (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  constraint workout_pauses_order check (ended_at is null or ended_at >= started_at)
);
create index workout_pauses_workout_idx on public.workout_pauses (workout_id);
select public.add_updated_at_trigger('workout_pauses');
select public.add_owner_policies('workout_pauses');

-- Trash: a deleted workout is purged 30 days later (TRASH_RETENTION_DAYS in packages/shared).
-- The clock is a parameter so the purge is testable; a scheduler passes now().
create or replace function public.purge_trash(clock timestamptz)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  purged integer;
begin
  delete from public.workouts
  where deleted_at is not null and deleted_at < clock - interval '30 days';
  get diagnostics purged = row_count;
  return purged;
end;
$$;
revoke all on function public.purge_trash(timestamptz) from public, anon, authenticated;
