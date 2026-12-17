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
-- generated:end stored_instant
revoke all on function public.stored_instant(timestamptz) from public, anon, authenticated;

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
