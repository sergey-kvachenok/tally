-- The major version of the PostgreSQL server: the one config.toml names. The one copy of this check:
-- its expected rows and who runs it are in schema/security-checks.ts.
select (pg_catalog.current_setting('server_version_num')::integer / 10000)::text as major_version;
