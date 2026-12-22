-- Every privilege on later objects the default privileges of the migration role `postgres` give the
-- client roles or PUBLIC, in schema public or in every schema: none may be
-- (decisions/data-model.md, "One write path"). A schema's defaults only add to the global ones, so
-- both are read. PUBLIC's built-in EXECUTE on functions has no row here while nothing revoked it:
-- client-privileges.sql shows it on a probe function. The one copy of this check: its expected rows
-- and who runs it are in schema/security-checks.ts.
select
  case when d.defaclnamespace = 0 then 'every schema' else d.defaclnamespace::regnamespace::text end
    as object_schema,
  d.defaclobjtype::text as object_type,
  case when a.grantee = 0 then 'PUBLIC' else pg_catalog.pg_get_userbyid(a.grantee)::text end
    as grantee,
  a.privilege_type as privilege
from pg_catalog.pg_default_acl d
cross join pg_catalog.aclexplode(d.defaclacl) a
where d.defaclrole = 'postgres'::regrole
  and d.defaclnamespace in (0, 'public'::regnamespace)
  and (a.grantee = 0 or pg_catalog.pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))
order by 1, 2, 3, 4;
