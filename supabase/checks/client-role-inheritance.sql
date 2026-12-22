-- Whether the client roles inherit the rights of the roles they are members of, as Supabase set it.
-- Recorded, not judged: a change from the last run is looked into. The one copy of this query: who
-- runs it is in schema/security-checks.ts.
select r.rolname::text as role, r.rolinherit::text as inherits
from pg_catalog.pg_roles r
where r.rolname in ('anon', 'authenticated')
order by 1;
