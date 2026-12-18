-- Every function of schema public that runs with its owner's rights: exactly the entry points
-- clients call (decisions/data-model.md, "Function grants are explicit"); every helper runs with
-- its caller's. The one copy of this check: the schema tests run it
-- (tests/function-safety.test.ts) and docs/setup.md runs it on Supabase.
select p.oid::regprocedure::text as function_name
from pg_catalog.pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prosecdef
order by 1;
