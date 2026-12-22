-- Whether the client roles can log in or bypass row-level security: neither may. The one copy of
-- this check: its expected rows and who runs it are in schema/security-checks.ts.
select r.rolname::text as role, r.rolcanlogin::text as can_login, r.rolbypassrls::text as bypasses_rls
from pg_catalog.pg_roles r
where r.rolname in ('anon', 'authenticated')
order by 1;
