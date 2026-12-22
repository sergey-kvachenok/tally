-- Whether the client roles can log in, bypass row-level security or are superusers, who bypass every
-- check whatever their other attributes say: neither may. The one copy of this check: its expected
-- rows and who runs it are in schema/security-checks.ts.
select
  r.rolname::text as role,
  r.rolcanlogin::text as can_login,
  r.rolbypassrls::text as bypasses_rls,
  r.rolsuper::text as is_superuser
from pg_catalog.pg_roles r
where r.rolname in (:client_roles)
order by 1;
