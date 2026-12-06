-- 0009: command log (idempotency + audit, never state), UI events, voice turns, voice quota.
-- command_log.payload is the one documented JSON column: an audit copy of the envelope.

create table public.command_log (
  command_id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null,
  kind text not null check (char_length(kind) between 1 and 60),
  source text not null check (source in ('ui', 'notification', 'voice')),
  priority text not null check (priority in ('normal', 'low')),
  client_ts timestamptz not null,
  applied_at timestamptz not null default now(),
  result text not null check (result in ('applied', 'refused')),
  refusal_reason text check (refusal_reason is null or char_length(refusal_reason) <= 60),
  payload jsonb not null,
  constraint command_log_refusal_pair check ((result = 'refused') = (refusal_reason is not null))
);
comment on column public.command_log.payload is
  'Audit copy of the command envelope. State is never read from it.';
create index command_log_user_applied_idx on public.command_log (user_id, applied_at desc);
-- Realtime filter on other devices' commands.
create index command_log_user_device_idx on public.command_log (user_id, device_id, applied_at desc);
-- Clients read their own log (Realtime, pull); writes come only from apply_commands.
alter table public.command_log enable row level security;
create policy "command_log: owner reads" on public.command_log
  for select using (public.is_active_user(user_id));
grant select on public.command_log to authenticated;

-- Screen and tap events; only the user id, never personal data. priority low in the outbox.
create table public.ui_events (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  device_id uuid not null,
  kind text not null check (kind in ('screen_view', 'screen_leave', 'tap', 'crash')),
  screen text not null check (char_length(screen) between 1 and 80),
  element text check (element is null or char_length(element) <= 80),
  occurred_at timestamptz not null
);
create index ui_events_user_idx on public.ui_events (user_id, occurred_at desc);
select public.add_append_only_policies('ui_events');

-- One conversation per workout. Audio is never stored; proposed and final commands point at
-- command_log. path none = nothing parsed (offline, no grammar match).
create table public.voice_turns (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  turn_no integer not null check (turn_no > 0),
  locale text not null check (locale in ('ru', 'en', 'pl')),
  text text not null check (char_length(text) <= 1000),
  path text not null check (path in ('grammar', 'model', 'none')),
  proposed_kind text check (proposed_kind is null or char_length(proposed_kind) <= 60),
  proposed_command_id uuid references public.command_log (command_id),
  outcome text not null check (outcome in ('applied', 'edited', 'rejected', 'offtopic', 'unclear')),
  final_command_id uuid references public.command_log (command_id),
  created_at timestamptz not null,
  unique (workout_id, turn_no)
);
create index voice_turns_user_idx on public.voice_turns (user_id, created_at desc);
select public.add_append_only_policies('voice_turns');

-- Daily limit of the online (model) path. Written by voice_intent only.
create table public.voice_quota (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (user_id, day)
);
alter table public.voice_quota enable row level security;
create policy "voice_quota: owner reads" on public.voice_quota
  for select using (public.is_active_user(user_id));
grant select on public.voice_quota to authenticated;
