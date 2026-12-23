-- 0001: what clients may do by default (decisions/data-model.md, "Access and integrity"). The
-- migration role creates every object, so these defaults cover each table, sequence and function
-- it creates later: a new object is closed to clients until a migration grants what a client
-- needs. Supabase grants anon and authenticated everything in public by default, and PostgreSQL
-- lets PUBLIC execute every new function (a global default, revoked globally).

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- An instant as it is stored (supabase/schema/stored-instant.ts): the column checks and the
-- server clocks call it, and so will the pull bound (decisions/offline.md, "Pull").
-- generated:begin stored_instant (generated; never edit by hand)
create function public.stored_instant(value timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
return case when pg_catalog.isfinite(value)
  then pg_catalog.date_trunc('milliseconds', value, 'UTC') end;
revoke all on function public.stored_instant(timestamptz) from public, anon, authenticated;
-- generated:end stored_instant

-- The server clock of a row (updated_at): every insert and update stamps it, whatever the row
-- says; it only drives pulls (decisions/data-model.md).
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := public.stored_instant(pg_catalog.now());
  return new;
end;
$$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- What every user-owned state table has besides its shape, its key and its references (decisions/
-- data-model.md, "Access and integrity"). Both are for migrations only.

-- The server's clocks of a row: its creation time and updated_at.
create function public.add_server_clocks(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute pg_catalog.format(
    'alter table %s alter column created_at set default public.stored_instant(pg_catalog.now())',
    target);
  execute pg_catalog.format(
    'create trigger set_updated_at before insert or update on %s '
      || 'for each row execute function public.set_updated_at()', target);
end;
$$;
revoke all on function public.add_server_clocks(regclass) from public, anon, authenticated;

-- Clients read their own rows and write none: state changes only through the write path ("One write
-- path").
create function public.add_owner_policies(target regclass)
returns void
language plpgsql
set search_path = ''
as $$
begin
  execute pg_catalog.format('alter table %s enable row level security', target);
  execute pg_catalog.format('revoke all on table %s from public, anon, authenticated', target);
  execute pg_catalog.format('grant select on table %s to authenticated', target);
  execute pg_catalog.format(
    'create policy owner_read on %s for select to authenticated '
      || 'using ((select auth.uid()) = user_id)', target);
end;
$$;
revoke all on function public.add_owner_policies(regclass) from public, anon, authenticated;
