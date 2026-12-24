-- 0009: the catalog exercises the user put in the archive (requirements 4.9). A row means that the
-- exercise is in it; to bring the exercise back deletes the row. The columns are rendered from the
-- stored row schema (ROW_SCHEMAS in packages/shared); the SQL after the block adds the keys, the
-- references, the server's clocks and the access of clients. An account has at most one row per catalog
-- exercise. The key to the catalog is plain, since the catalog is shared reference data. The edits of
-- an exercise (0008) say nothing of the archive: a command writes their row whole, and would send an
-- old mark again with them.

-- generated:begin archived_exercises (generated; never edit by hand)
create table public.archived_exercises (
  id uuid not null,
  user_id uuid not null,
  exercise_slug text not null,
  client_ts timestamptz not null constraint archived_exercises_client_ts_check check (client_ts is not distinct from public.stored_instant(client_ts)),
  updated_at timestamptz not null constraint archived_exercises_updated_at_check check (updated_at is not distinct from public.stored_instant(updated_at)),
  created_at timestamptz not null constraint archived_exercises_created_at_check check (created_at is not distinct from public.stored_instant(created_at))
);
-- generated:end archived_exercises

alter table public.archived_exercises
  add constraint archived_exercises_pkey primary key (id),
  add constraint archived_exercises_user_id_exercise_slug_key unique (user_id, exercise_slug),
  add constraint archived_exercises_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  add constraint archived_exercises_exercise_slug_fkey
    foreign key (exercise_slug) references public.catalog_exercises (slug);

select public.add_server_clocks('public.archived_exercises');
select public.add_owner_policies('public.archived_exercises');
