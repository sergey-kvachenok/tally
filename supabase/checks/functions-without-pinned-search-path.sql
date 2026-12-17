-- Every function of schema public whose search_path is not pinned to the empty path: none may be
-- (.claude/rules/supabase.md, "Functions"), since an unpinned definer function resolves names
-- through the caller's path. The one copy of this check: the schema tests run it
-- (tests/function-safety.test.ts) and docs/setup.md runs it on Supabase.
select p.oid::regprocedure::text as function_name
from pg_catalog.pg_proc p
where p.pronamespace = 'public'::regnamespace
  and not coalesce('search_path=""' = any (p.proconfig), false)
order by 1;
