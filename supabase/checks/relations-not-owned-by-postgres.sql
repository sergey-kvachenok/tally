-- Every table and view of schema public that `postgres` does not own: none may be, since the
-- default privileges the migrations set belong to that role (migrations/0001_access.sql). The one
-- copy of this check: its expected rows and who runs it are in schema/security-checks.ts.
select c.relname::text as relation, pg_catalog.pg_get_userbyid(c.relowner)::text as owner
from pg_catalog.pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'm', 'p', 'f')
  and c.relowner <> 'postgres'::regrole
order by 1;
