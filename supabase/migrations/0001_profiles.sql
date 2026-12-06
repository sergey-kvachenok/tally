-- 0001: user profile, settings and the RLS template every later table copies.
-- Rules: normalized tables, one per entity, no JSON columns; RLS is the only authorization.

create extension if not exists "pgcrypto";

-- Enum-like checks are plain text + check constraints so the app's constants stay the truth.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'blocked')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  anonymized_at timestamptz,
  link_reminder_dismissed boolean not null default false
);
comment on table public.profiles is 'One row per auth user. No email, no name: identity lives in auth.identities.';

create table public.user_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  display_unit text not null default 'kg' check (display_unit in ('kg', 'lb')),
  default_rest_sec integer not null default 90 check (default_rest_sec > 0),
  progression_enabled boolean not null default true,
  sound_enabled boolean not null default true,
  vibration_enabled boolean not null default true,
  locale text check (locale in ('ru', 'en', 'pl')),
  theme text not null default 'chalk' check (theme in ('chalk', 'clay', 'steel', 'night')),
  theme_mode text not null default 'system' check (theme_mode in ('system', 'light', 'dark')),
  updated_at timestamptz not null default now()
);

-- A profile and its settings appear with the auth user (anonymous sign-in on first launch).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Shared predicate for every policy: the caller is this user and is not blocked.
create or replace function public.is_active_user(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = target
      and p.id = auth.uid()
      and p.status = 'active'
      and p.deleted_at is null
  );
$$;

-- RLS template. Copy these four policies for each user-owned table, keyed by its user column.
alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;

create policy "profiles: owner reads" on public.profiles
  for select using (id = auth.uid());
create policy "profiles: owner updates own flags" on public.profiles
  for update using (public.is_active_user(id)) with check (id = auth.uid() and status = 'active');
-- insert/delete: trigger and server functions only (no policy = denied for clients).

create policy "user_settings: owner reads" on public.user_settings
  for select using (user_id = auth.uid());
create policy "user_settings: owner updates" on public.user_settings
  for update using (public.is_active_user(user_id)) with check (user_id = auth.uid());

grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.user_settings to authenticated;
