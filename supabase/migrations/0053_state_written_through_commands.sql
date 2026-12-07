-- 0053: one write path. Clients read their rows through RLS and change state only through
-- apply_commands (security definer); the one direct write the app performs is the device
-- upsert before its first send (apps/mobile/src/lib/sync/supabase-gateway.ts). Reads, RLS
-- and the owner read policies stay as they are.

-- Existing tables: no client role inserts, updates, deletes or truncates, except the device
-- upsert (insert, then update on conflict).
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;
grant insert, update on public.devices to authenticated;

-- Server-only tables (no policy) are not even readable through the API: Supabase's default
-- grants would otherwise answer an empty result instead of permission denied.
revoke all on public.admin_users, public.promo_codes from anon, authenticated;

-- Tables, views and sequences a later migration creates start without client writes as well.
-- Functions already start without execute for clients (0021 revoked those defaults).
alter default privileges in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- A write policy no grant reaches would read as a permission: only the device ones remain.
do $$
declare
  p record;
begin
  for p in
    select pol.polname, c.relname from pg_policy pol
    join pg_class c on c.oid = pol.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and pol.polcmd in ('a', 'w', 'd', '*')
      and not (c.relname = 'devices' and pol.polcmd in ('a', 'w'))
  loop
    execute format('drop policy %I on public.%I', p.polname, p.relname);
  end loop;
end;
$$;

-- The owner template of 0002 for later tables: the active owner reads own rows; writes go
-- through commands. One template: the append-only variant (0009's logs) is the same now.
create or replace function public.add_owner_policies(tbl text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format(
    'create policy %I on public.%I for select using (public.is_active_user(user_id))',
    tbl || ': owner reads', tbl);
  execute format('grant select on public.%I to authenticated', tbl);
end;
$$;
revoke all on function public.add_owner_policies(text) from public, anon, authenticated;
drop function public.add_append_only_policies(text);
