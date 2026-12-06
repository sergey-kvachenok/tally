-- 0013: entitlement list for the phone cache and the admin summary for the Supabase panel.

-- compute_entitlements: the rights in force now. Plans and trials become rows in
-- entitlements when granted (grant_trial, redeem_promo, admin_grant), so the list is the
-- non-revoked rows; valid_until null = forever. The phone keeps a right 7 more days offline.
create or replace function public.compute_entitlements(target uuid)
returns table (feature_key text, valid_until timestamptz, source text, granted_at timestamptz)
language sql
stable
security invoker
as $$
  select distinct on (e.feature_key)
    e.feature_key, e.valid_until, e.source, e.granted_at
  from public.entitlements e
  where e.user_id = target and e.revoked_at is null
  order by e.feature_key, e.valid_until desc nulls first, e.granted_at desc;
$$;

create view public.v_user_entitlements with (security_invoker = on) as
select e.user_id, c.feature_key, c.valid_until, c.source, c.granted_at
from (select distinct user_id from public.entitlements) e
cross join lateral public.compute_entitlements(e.user_id) c;

grant select on public.v_user_entitlements to authenticated;

-- Admin summary: visible to ids in admin_users only (the panel sets request.jwt.claim.sub
-- before querying). Owner-rights view (security_invoker off): it reads auth.identities and
-- entitlements of every user, which RLS would hide from a function running as the caller.
create view public.v_admin_user_summary with (security_invoker = off) as
select
  p.id as user_id,
  p.created_at,
  p.status,
  p.deleted_at,
  (
    select string_agg(i.provider, ',' order by i.provider)
    from auth.identities i where i.user_id = p.id
  ) as sign_in_methods,
  (
    select string_agg(distinct e.feature_key, ',' order by e.feature_key)
    from public.entitlements e where e.user_id = p.id and e.revoked_at is null
  ) as features,
  (
    select count(*)::integer from public.workouts w
    where w.user_id = p.id and w.deleted_at is null and w.finished_at is not null
  ) as workouts,
  (select max(l.applied_at) from public.command_log l where l.user_id = p.id) as last_activity_at,
  (
    select coalesce(q.requests, 0) from public.voice_quota q
    where q.user_id = p.id and q.day = current_date
  ) as voice_requests_today
from public.profiles p
where public.is_admin();

grant select on public.v_admin_user_summary to authenticated;
