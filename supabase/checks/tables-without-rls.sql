-- Every table of schema public without row-level security: none may be (decisions/data-model.md,
-- "Client reads are RLS policies"). The one copy of this check: the schema tests run it
-- (tests/client-privileges.test.ts) and docs/setup.md runs it on Supabase.
select c.relname::text as table_name
from pg_catalog.pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity
order by 1;
