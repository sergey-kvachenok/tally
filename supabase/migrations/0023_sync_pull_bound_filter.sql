-- 0023: forward-only over 0022. sync_pull_bound() counts every session with an open
-- transaction (xact_start set), not only those holding an xid or a snapshot: an idle-in-
-- transaction session has neither and still stamps later rows with its old xact_start.
-- Autovacuum workers and walsenders never write user rows. Without pg_read_all_stats the
-- owner would see no other session's xact_start, so the function refuses loudly instead
-- of falling back to now() (docs/setup.md §3.7).
create or replace function public.sync_pull_bound()
returns timestamptz
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_oldest timestamptz;
begin
  if not pg_has_role(current_user, 'pg_read_all_stats', 'member') then
    raise exception using errcode = 'insufficient_privilege',
      message = 'sync_pull_bound: the owner is not a member of pg_read_all_stats';
  end if;
  select min(a.xact_start) into v_oldest
  from pg_stat_activity a
  where a.pid <> pg_backend_pid()
    and a.datname = current_database()
    and a.xact_start is not null
    and a.backend_type not in ('autovacuum worker', 'walsender');
  return least(now(), coalesce(v_oldest, now()));
end;
$$;
