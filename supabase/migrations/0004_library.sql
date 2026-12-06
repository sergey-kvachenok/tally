-- 0004: the user's library: a layer over the catalog plus own exercises. A row for a catalog
-- exercise appears on first touch and keeps its id forever; null overrides mean "from the
-- catalog". Merging moves history into another row and archives the duplicate.

create table public.user_exercises (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  catalog_id uuid references public.catalog_exercises (id),
  name text check (name is null or char_length(name) between 1 and 80),
  type text not null check (type in ('weight_reps', 'bodyweight', 'time')),
  equipment text check (
    equipment is null
    or equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'bodyweight', 'other')
  ),
  step_kg numeric(5, 2) not null check (step_kg > 0),
  step_lb numeric(5, 2) not null check (step_lb > 0),
  display_unit text check (display_unit is null or display_unit in ('kg', 'lb')),
  per_side boolean not null default false,
  progression_enabled boolean not null default true,
  description text check (description is null or char_length(description) <= 2000),
  hidden boolean not null default false,
  archived_at timestamptz,
  merged_into uuid references public.user_exercises (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  -- An own exercise must carry its name; a catalog one may fall back to the catalog name.
  constraint user_exercises_name_or_catalog check (catalog_id is not null or name is not null),
  constraint user_exercises_no_self_merge check (merged_into is null or merged_into <> id)
);
-- One library row per catalog exercise per user.
create unique index user_exercises_catalog_idx
  on public.user_exercises (user_id, catalog_id) where catalog_id is not null;
-- The library list: live, visible rows.
create index user_exercises_live_idx
  on public.user_exercises (user_id) where archived_at is null and not hidden;
select public.add_updated_at_trigger('user_exercises');
select public.add_owner_policies('user_exercises');

-- Muscle overrides. Any row here replaces the catalog's muscle list for that exercise.
create table public.user_exercise_muscles (
  exercise_id uuid not null references public.user_exercises (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  muscle text not null check (
    muscle in (
      'chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms',
      'core', 'quads', 'hamstrings', 'glutes', 'calves'
    )
  ),
  role text not null check (role in ('primary', 'secondary')),
  primary key (exercise_id, muscle)
);
create unique index user_exercise_muscles_primary_idx
  on public.user_exercise_muscles (exercise_id) where role = 'primary';
select public.add_owner_policies('user_exercise_muscles');

-- A merge is reversible: undone_at set = history moved back, duplicate restored.
create table public.exercise_merges (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  from_exercise_id uuid not null references public.user_exercises (id) on delete cascade,
  into_exercise_id uuid not null references public.user_exercises (id) on delete cascade,
  merged_at timestamptz not null,
  undone_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  constraint exercise_merges_distinct check (from_exercise_id <> into_exercise_id)
);
create index exercise_merges_user_idx on public.exercise_merges (user_id, merged_at desc);
select public.add_updated_at_trigger('exercise_merges');
select public.add_owner_policies('exercise_merges');
