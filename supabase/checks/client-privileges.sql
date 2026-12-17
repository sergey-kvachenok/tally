-- Every privilege the client roles hold in schema public: on tables and views (MAINTAIN
-- included), on columns beyond their table's, on sequences and on functions. A table, a sequence
-- and a function created in the same transaction, which is rolled back, show what objects a
-- later migration creates get by default. The one copy of this check: the schema tests run it
-- (tests/client-privileges.test.ts) and docs/setup.md runs it on Supabase.
begin;

create table public.zz_later_probe (id int);
create sequence public.zz_later_probe_seq;
create function public.zz_later_probe_fn() returns int language sql as 'select 1';

with
  roles (role) as (values ('anon'), ('authenticated')),
  relations as (
    select c.oid, c.relname::text as name from pg_catalog.pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
  )
select 'table' as kind, t.name as object, r.role, p.privilege
from relations t cross join roles r
cross join unnest(array[
  'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'
]) p (privilege)
where pg_catalog.has_table_privilege(r.role, t.oid, p.privilege)
union all
select 'column', t.name || '.' || a.attname, r.role, p.privilege
from relations t
join pg_catalog.pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped
cross join roles r
cross join unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES']) p (privilege)
where pg_catalog.has_column_privilege(r.role, t.oid, a.attnum, p.privilege)
  and not pg_catalog.has_table_privilege(r.role, t.oid, p.privilege)
union all
select 'sequence', c.relname::text, r.role, p.privilege
from pg_catalog.pg_class c cross join roles r
cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) p (privilege)
where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
  and pg_catalog.has_sequence_privilege(r.role, c.oid, p.privilege)
union all
select 'function', f.oid::regprocedure::text, r.role, 'EXECUTE'
from pg_catalog.pg_proc f cross join roles r
where f.pronamespace = 'public'::regnamespace
  and pg_catalog.has_function_privilege(r.role, f.oid, 'EXECUTE')
order by 1, 2, 3, 4;

rollback;
