-- 0004: the tables a command's row changes may write and the operations each accepts: the
-- server-owned allowlist (decisions/offline.md, "Row changes"), never taken from the client. The
-- client's table names, keys and operation types are generated from it and from the tables'
-- primary keys (packages/shared/src/model/row-change-tables.generated.ts). The settings row is
-- only ever updated by a command.
create function public.cmd_row_change_tables()
returns table (table_name text, ops text[])
language sql
immutable
set search_path = ''
as $$
  values ('user_settings', array['update'])
$$;
revoke all on function public.cmd_row_change_tables() from public, anon, authenticated;
