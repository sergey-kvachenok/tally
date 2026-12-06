-- 0005: templates and their versions. Every "Done" in the editor writes a new version; old
-- versions stay so a workout can compare plan and fact. Weight is never stored in a template.

create table public.templates (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  default_rest_sec integer check (default_rest_sec is null or default_rest_sec > 0),
  note text check (note is null or char_length(note) <= 2000),
  archived_at timestamptz,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
-- Names are unique among live templates only; an archived one frees its name.
create unique index templates_live_name_idx
  on public.templates (user_id, lower(name)) where archived_at is null;
create index templates_user_idx on public.templates (user_id) where archived_at is null;
select public.add_updated_at_trigger('templates');
select public.add_owner_policies('templates');

create table public.template_versions (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  template_id uuid not null references public.templates (id) on delete cascade,
  version_no integer not null check (version_no > 0),
  default_rest_sec integer check (default_rest_sec is null or default_rest_sec > 0),
  note text check (note is null or char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  client_ts timestamptz not null,
  unique (template_id, version_no)
);
select public.add_owner_policies('template_versions');

alter table public.templates
  add constraint templates_current_version_fk
  foreign key (current_version_id) references public.template_versions (id)
  deferrable initially deferred;

-- A superset: ordered exercises done back to back, rest after the round.
create table public.template_superset_groups (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  version_id uuid not null references public.template_versions (id) on delete cascade,
  rounds integer not null check (rounds > 0),
  inner_rest_sec integer not null default 0 check (inner_rest_sec >= 0),
  rest_after_round_sec integer check (rest_after_round_sec is null or rest_after_round_sec > 0)
);
select public.add_owner_policies('template_superset_groups');

-- Immutable inside a version. Reps target is a number (min = max) or a range; a time
-- exercise carries target_seconds instead.
create table public.template_exercises (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  version_id uuid not null references public.template_versions (id) on delete cascade,
  exercise_id uuid not null references public.user_exercises (id),
  position integer not null check (position >= 0),
  work_sets integer not null check (work_sets >= 0),
  target_reps_min integer check (target_reps_min is null or target_reps_min > 0),
  target_reps_max integer check (target_reps_max is null or target_reps_max > 0),
  target_seconds integer check (target_seconds is null or target_seconds > 0),
  warmup_sets integer not null default 0 check (warmup_sets >= 0),
  rest_sec integer check (rest_sec is null or rest_sec > 0),
  superset_group_id uuid references public.template_superset_groups (id) on delete set null,
  note text check (note is null or char_length(note) <= 2000),
  unique (version_id, position),
  constraint template_exercises_reps_range check (
    target_reps_min is null or target_reps_max is null or target_reps_min <= target_reps_max
  )
);
create index template_exercises_exercise_idx on public.template_exercises (exercise_id);
select public.add_owner_policies('template_exercises');
