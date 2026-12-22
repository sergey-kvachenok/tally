-- Every function of schema public that runs with its owner's rights: exactly the entry points
-- clients call (decisions/data-model.md, "Function grants are explicit"); every helper runs with
-- its caller's. The one copy of this check: its expected rows and who runs
-- it are in schema/security-checks.ts.
select p.oid::regprocedure::text as function_name
from pg_catalog.pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prosecdef
order by 1;
