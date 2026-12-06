-- 0002: helpers every later migration reuses: updated_at trigger, owner-policy template,
-- devices, admin list. Rules: RLS is the only authorization; blocked users read nothing.

-- Server clock of the last write. Sync pulls rows by updated_at; last-write-wins is decided
-- by client_ts (set by the command), never by this column.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.add_updated_at_trigger(tbl text)
returns void
language plpgsql
as $$
begin
  execute format(
    'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
    tbl || '_set_updated_at', tbl);
end;
$$;

-- The RLS template of 0001 (is_active_user) applied to a table keyed by user_id:
-- the owner, while active, reads and writes only own rows; a blocked or deleted account
-- matches no policy at all. No other authorization exists.
create or replace function public.add_owner_policies(tbl text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format(
    'create policy %I on public.%I for select using (public.is_active_user(user_id))',
    tbl || ': owner reads', tbl);
  execute format(
    'create policy %I on public.%I for insert with check (public.is_active_user(user_id))',
    tbl || ': owner inserts', tbl);
  execute format(
    'create policy %I on public.%I for update using (public.is_active_user(user_id)) with check (public.is_active_user(user_id))',
    tbl || ': owner updates', tbl);
  execute format(
    'create policy %I on public.%I for delete using (public.is_active_user(user_id))',
    tbl || ': owner deletes', tbl);
  execute format('grant select, insert, update, delete on public.%I to authenticated', tbl);
end;
$$;

-- Append-only logs (events, voice turns): the owner inserts and reads; nothing is edited.
create or replace function public.add_append_only_policies(tbl text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format(
    'create policy %I on public.%I for select using (public.is_active_user(user_id))',
    tbl || ': owner reads', tbl);
  execute format(
    'create policy %I on public.%I for insert with check (public.is_active_user(user_id))',
    tbl || ': owner inserts', tbl);
  execute format('grant select, insert on public.%I to authenticated', tbl);
end;
$$;

-- Reference data (catalog, plans, features): every signed-in user reads, only migrations and
-- security-definer functions write.
create or replace function public.add_reference_policies(tbl text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format(
    'create policy %I on public.%I for select to authenticated using (true)',
    tbl || ': authenticated reads', tbl);
  execute format('grant select on public.%I to authenticated', tbl);
end;
$$;

-- Administrators are user ids listed here. A table rather than a GUC: readable without
-- code, editable from the Supabase panel per environment, survives restarts, no
-- superuser needed. No policy and no grant: only security-definer functions read it.
create table public.admin_users (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),
  note text
);
alter table public.admin_users enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users a where a.user_id = auth.uid());
$$;

-- One row per installed app instance; id is the client-generated deviceId.
create table public.devices (
  id uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('android', 'ios')),
  app_version text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null
);
create index devices_user_idx on public.devices (user_id);
select public.add_updated_at_trigger('devices');
select public.add_owner_policies('devices');
