-- 0006: programs: a cycle of templates with no dates. Periods record when a program was the
-- active one (analytics); rounds are passes over the cycle; round items carry the queue status.

create table public.programs (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  note text check (note is null or char_length(note) <= 2000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
create index programs_user_idx on public.programs (user_id) where archived_at is null;
select public.add_updated_at_trigger('programs');
select public.add_owner_policies('programs');

-- Cycle positions. A template may appear twice; removed_at keeps history consistent.
create table public.program_positions (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  template_id uuid not null references public.templates (id),
  position integer not null check (position >= 0),
  preferred_weekday integer check (preferred_weekday is null or preferred_weekday between 1 and 7),
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null
);
create index program_positions_program_idx
  on public.program_positions (program_id, position) where removed_at is null;
select public.add_updated_at_trigger('program_positions');
select public.add_owner_policies('program_positions');

-- A period = the time a program was active. Exactly one open period per user.
create table public.program_periods (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  program_id uuid not null references public.programs (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  constraint program_periods_order check (ended_at is null or ended_at >= started_at)
);
create unique index program_periods_active_idx
  on public.program_periods (user_id) where ended_at is null;
create index program_periods_program_idx on public.program_periods (program_id, started_at desc);
select public.add_updated_at_trigger('program_periods');
select public.add_owner_policies('program_periods');

create table public.program_rounds (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  period_id uuid not null references public.program_periods (id) on delete cascade,
  round_no integer not null check (round_no > 0),
  started_at timestamptz not null,
  created_at timestamptz not null default now(),
  client_ts timestamptz not null,
  unique (period_id, round_no)
);
select public.add_owner_policies('program_rounds');

-- workout_id is linked from 0007 (workouts reference round items; the back-reference is
-- added there to keep the dependency one-directional).
create table public.program_round_items (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round_id uuid not null references public.program_rounds (id) on delete cascade,
  position_id uuid not null references public.program_positions (id),
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  skipped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_ts timestamptz not null,
  unique (round_id, position_id)
);
select public.add_updated_at_trigger('program_round_items');
select public.add_owner_policies('program_round_items');
