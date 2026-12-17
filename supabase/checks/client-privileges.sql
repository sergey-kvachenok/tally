-- Every privilege the client roles hold on the objects of schema public, the schema the Data API
-- exposes: on tables and views (MAINTAIN included), on columns (system columns included) beyond
-- their table's, on sequences and on functions; each also with its grant option. A table, a
-- sequence and a function created in the same transaction, which is rolled back, show what
-- objects a later migration creates get by default. It does not audit schema USAGE or CREATE,
-- other schemas, the USAGE of types and domains, or large objects. The one copy of this check:
-- the schema tests run it (tests/client-privileges.test.ts) and docs/setup.md runs it on
-- Supabase.
begin;

create table public.zz_later_probe (id int);
create sequence public.zz_later_probe_seq;
create function public.zz_later_probe_fn() returns int language sql as 'select 1';

with
  roles (role) as (values ('anon'), ('authenticated')),
  grant_options (suffix) as (values (''), (' WITH GRANT OPTION')),
  relations as (
    select c.oid, c.relname::text as name from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
  ),
  table_privileges (privilege) as (
    select p || g.suffix from grant_options g
    cross join unnest(array[
      'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
    ]) p
  ),
  column_privileges (privilege) as (
    select p || g.suffix from grant_options g
    cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p
  ),
  sequence_privileges (privilege) as (
    select p || g.suffix from grant_options g cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) p
  )
select 'table' as kind, t.name as object, r.role, p.privilege
from relations t cross join roles r cross join table_privileges p
where pg_catalog.has_table_privilege(r.role, t.oid, p.privilege)
union all
select 'column', t.name || '.' || a.attname, r.role, p.privilege
from relations t
join pg_catalog.pg_attribute a on a.attrelid = t.oid and not a.attisdropped
cross join roles r cross join column_privileges p
where pg_catalog.has_column_privilege(r.role, t.oid, a.attnum, p.privilege)
  and not pg_catalog.has_table_privilege(r.role, t.oid, p.privilege)
union all
select 'sequence', c.relname::text, r.role, p.privilege
from pg_catalog.pg_class c cross join roles r cross join sequence_privileges p
where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
  and pg_catalog.has_sequence_privilege(r.role, c.oid, p.privilege)
union all
select 'function', f.oid::regprocedure::text, r.role, 'EXECUTE' || g.suffix
from pg_catalog.pg_proc f cross join roles r cross join grant_options g
where f.pronamespace = 'public'::regnamespace
  and pg_catalog.has_function_privilege(r.role, f.oid, 'EXECUTE' || g.suffix)
order by 1, 2, 3, 4;

rollback;
