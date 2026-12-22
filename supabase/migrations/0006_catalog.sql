-- 0006: the exercise catalog (requirements 2), shared by every account. The tables are rendered from
-- the catalog's row schemas (CATALOG_TABLES in packages/shared); their one writer is the loader of
-- supabase/seed/catalog.json (supabase/seed/README.md), so what an entry may hold is checked there,
-- on the source, and no client writes.

-- Reference data (decisions/data-model.md, "Client reads are RLS policies"): every signed-in user
-- reads the table, no client writes it. For migrations only.
create function public.add_reference_policies(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute pg_catalog.format('alter table %s enable row level security', target);
  execute pg_catalog.format('revoke all on table %s from public, anon, authenticated', target);
  execute pg_catalog.format('grant select on table %s to authenticated', target);
  execute pg_catalog.format(
    'create policy reference_read on %s for select to authenticated using (true)', target);
end;
$$;
revoke all on function public.add_reference_policies(regclass) from public, anon, authenticated;

-- Every version the loader has put here; the newest is the version of the catalog. A version may
-- change no exercise, so the exercises' own stamps do not give it. Server-only.
create table public.catalog_versions (
  version integer constraint catalog_versions_pkey primary key
);
alter table public.catalog_versions enable row level security;
revoke all on table public.catalog_versions from public, anon, authenticated;

-- generated:begin catalog_exercises (generated; never edit by hand)
create table public.catalog_exercises (
  slug text not null,
  type text not null constraint catalog_exercises_type_check check (type in ('weight_reps', 'bodyweight', 'time', 'cardio')),
  equipment text constraint catalog_exercises_equipment_check check (equipment in ('barbell', 'dumbbell', 'machine', 'cable', 'kettlebell')),
  muscle_group text constraint catalog_exercises_muscle_group_check check (muscle_group in ('chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms', 'core', 'quads', 'hamstrings', 'glutes', 'calves')),
  records_distance boolean not null,
  records_time boolean not null,
  records_reps boolean not null,
  is_retired boolean not null,
  catalog_version integer not null,
  constraint catalog_exercises_pkey primary key (slug)
);
-- generated:end catalog_exercises

-- generated:begin catalog_exercise_names (generated; never edit by hand)
create table public.catalog_exercise_names (
  exercise_slug text not null,
  locale text not null constraint catalog_exercise_names_locale_check check (locale in ('ru', 'en', 'pl')),
  name text not null,
  constraint catalog_exercise_names_pkey primary key (exercise_slug, locale)
);
-- generated:end catalog_exercise_names

-- generated:begin catalog_exercise_synonyms (generated; never edit by hand)
create table public.catalog_exercise_synonyms (
  exercise_slug text not null,
  locale text not null constraint catalog_exercise_synonyms_locale_check check (locale in ('ru', 'en', 'pl')),
  synonym text not null,
  constraint catalog_exercise_synonyms_pkey primary key (exercise_slug, locale, synonym)
);
-- generated:end catalog_exercise_synonyms

-- The phone reads an exercise with its names and synonyms in one request, which goes by these keys.
alter table public.catalog_exercises
  add constraint catalog_exercises_catalog_version_fkey
    foreign key (catalog_version) references public.catalog_versions (version);
alter table public.catalog_exercise_names
  add constraint catalog_exercise_names_exercise_slug_fkey
    foreign key (exercise_slug) references public.catalog_exercises (slug);
alter table public.catalog_exercise_synonyms
  add constraint catalog_exercise_synonyms_exercise_slug_fkey
    foreign key (exercise_slug) references public.catalog_exercises (slug);

select public.add_reference_policies('public.catalog_exercises');
select public.add_reference_policies('public.catalog_exercise_names');
select public.add_reference_policies('public.catalog_exercise_synonyms');
