-- 0003: exercise catalog. No user_id: shared reference data, seeded from supabase/seed,
-- versioned by catalog_version so a phone pulls only rows newer than its copy.
-- Enum-like columns are text + check; the app's constants (packages/shared) are the truth.

create table public.catalog_exercises (
  id uuid primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  type text not null check (type in ('weight_reps', 'bodyweight', 'time')),
  equipment text not null check (
    equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'kettlebell', 'bodyweight', 'other')
  ),
  default_step_kg numeric(5, 2) not null check (default_step_kg > 0),
  default_step_lb numeric(5, 2) not null check (default_step_lb > 0),
  catalog_version integer not null check (catalog_version > 0),
  retired_at timestamptz
);
comment on table public.catalog_exercises is
  'Base exercises. Names, synonyms and muscles live in their own tables (one row per locale / muscle).';
create index catalog_exercises_version_idx on public.catalog_exercises (catalog_version);

create table public.catalog_exercise_names (
  exercise_id uuid not null references public.catalog_exercises (id) on delete cascade,
  locale text not null check (locale in ('ru', 'en', 'pl')),
  name text not null check (char_length(name) between 1 and 80),
  primary key (exercise_id, locale)
);

create table public.catalog_exercise_synonyms (
  exercise_id uuid not null references public.catalog_exercises (id) on delete cascade,
  locale text not null check (locale in ('ru', 'en', 'pl')),
  synonym text not null check (char_length(synonym) between 1 and 80),
  primary key (exercise_id, locale, synonym)
);

-- Fixed list of ~12 muscle groups: one model for the library filter and the future muscle map.
create table public.catalog_exercise_muscles (
  exercise_id uuid not null references public.catalog_exercises (id) on delete cascade,
  muscle text not null check (
    muscle in (
      'chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms',
      'core', 'quads', 'hamstrings', 'glutes', 'calves'
    )
  ),
  role text not null check (role in ('primary', 'secondary')),
  primary key (exercise_id, muscle)
);
-- At most one primary muscle per exercise.
create unique index catalog_exercise_muscles_primary_idx
  on public.catalog_exercise_muscles (exercise_id) where role = 'primary';

select public.add_reference_policies('catalog_exercises');
select public.add_reference_policies('catalog_exercise_names');
select public.add_reference_policies('catalog_exercise_synonyms');
select public.add_reference_policies('catalog_exercise_muscles');
