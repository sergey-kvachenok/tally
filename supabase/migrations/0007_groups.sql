-- 0007: the groups of the library (requirements 2.2, 4.1, 4.8, 4.9): the user's own ones, the place
-- of a group among all of them, and the groups in the archive. A muscle group is a value of the shared
-- list and has no row of its own, so the last two tables name a group of either kind, and only one:
-- two columns, exactly one of them set. The columns, types and checks are rendered from the stored row
-- schemas (ROW_SCHEMAS, ROW_RULES in packages/shared); the SQL after the blocks adds the keys, the
-- references, the server's clocks and the access of clients. An account has at most one row per group
-- in each of the two; a null is distinct, so the two unique constraints do not meet. An own group is
-- named together with the account, so nobody names another account's (decisions/data-model.md,
-- "References stay inside one account"). It is never deleted, so no row goes with it.

-- generated:begin own_groups (generated; never edit by hand)
create table public.own_groups (
  id uuid not null,
  user_id uuid not null,
  name text not null constraint own_groups_name_check check (pg_catalog.char_length(name) <= 24 and pg_catalog.btrim(name, E'\u0009\u000a\u000b\u000c\u000d\u0020\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff') <> ''),
  client_ts timestamptz not null constraint own_groups_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint own_groups_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint own_groups_created_at_check check (created_at is not distinct from public.stored_instant(created_at))
);
-- generated:end own_groups

-- generated:begin group_places (generated; never edit by hand)
create table public.group_places (
  id uuid not null,
  user_id uuid not null,
  muscle_group text constraint group_places_muscle_group_check check (muscle_group in ('chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms', 'core', 'quads', 'hamstrings', 'glutes', 'calves')),
  own_group_id uuid,
  position integer not null constraint group_places_position_check check (position between 0 and 2147483647),
  client_ts timestamptz not null constraint group_places_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint group_places_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint group_places_created_at_check check (created_at is not distinct from public.stored_instant(created_at)),
  constraint group_places_muscle_group_own_group_id_check check (pg_catalog.num_nonnulls(muscle_group, own_group_id) = 1)
);
-- generated:end group_places

-- generated:begin archived_groups (generated; never edit by hand)
create table public.archived_groups (
  id uuid not null,
  user_id uuid not null,
  muscle_group text constraint archived_groups_muscle_group_check check (muscle_group in ('chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms', 'core', 'quads', 'hamstrings', 'glutes', 'calves')),
  own_group_id uuid,
  client_ts timestamptz not null constraint archived_groups_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint archived_groups_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint archived_groups_created_at_check check (created_at is not distinct from public.stored_instant(created_at)),
  constraint archived_groups_muscle_group_own_group_id_check check (pg_catalog.num_nonnulls(muscle_group, own_group_id) = 1)
);
-- generated:end archived_groups

alter table public.own_groups
  add constraint own_groups_pkey primary key (id),
  add constraint own_groups_id_user_id_key unique (id, user_id),
  add constraint own_groups_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade;
create index own_groups_user_id_idx on public.own_groups (user_id);

alter table public.group_places
  add constraint group_places_pkey primary key (id),
  add constraint group_places_user_id_muscle_group_key unique (user_id, muscle_group),
  add constraint group_places_user_id_own_group_id_key unique (user_id, own_group_id),
  add constraint group_places_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint group_places_own_group_id_fkey
    foreign key (own_group_id, user_id) references public.own_groups (id, user_id);

alter table public.archived_groups
  add constraint archived_groups_pkey primary key (id),
  add constraint archived_groups_user_id_muscle_group_key unique (user_id, muscle_group),
  add constraint archived_groups_user_id_own_group_id_key unique (user_id, own_group_id),
  add constraint archived_groups_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint archived_groups_own_group_id_fkey
    foreign key (own_group_id, user_id) references public.own_groups (id, user_id);

select public.add_server_clocks('public.own_groups');
select public.add_server_clocks('public.group_places');
select public.add_server_clocks('public.archived_groups');
select public.add_owner_policies('public.own_groups');
select public.add_owner_policies('public.group_places');
select public.add_owner_policies('public.archived_groups');
