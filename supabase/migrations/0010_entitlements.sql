-- 0010: access rights. The app checks can(feature) over the cached list of entitlements;
-- plans, features and trial settings are reference data; entitlements are written only by
-- security-definer functions (trial, promo, admin, later subscription).

create table public.features (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  description text not null
);
comment on table public.features is 'Mirror of FEATURE in packages/shared; a test keeps both equal.';

create table public.plans (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  name text not null
);

create table public.plan_features (
  plan_key text not null references public.plans (key) on delete cascade,
  feature_key text not null references public.features (key) on delete cascade,
  primary key (plan_key, feature_key)
);

-- Trial rules change without a release: feature or plan, for how many days, granted when.
create table public.trial_config (
  id uuid primary key default gen_random_uuid(),
  feature_key text references public.features (key) on delete cascade,
  plan_key text references public.plans (key) on delete cascade,
  days integer not null check (days > 0),
  granted_on text not null check (granted_on in ('account_created', 'first_use')),
  active boolean not null default true,
  constraint trial_config_one_target check ((feature_key is null) <> (plan_key is null))
);

select public.add_reference_policies('features');
select public.add_reference_policies('plans');
select public.add_reference_policies('plan_features');
select public.add_reference_policies('trial_config');

-- Admin action log: who, when, what, why. Written only by admin_* functions (S10a).
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.profiles (id),
  target_user_id uuid not null references public.profiles (id) on delete cascade,
  action text not null check (
    action in ('block', 'unblock', 'grant', 'revoke', 'restore_account')
  ),
  reason text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);
create index admin_actions_target_idx on public.admin_actions (target_user_id, created_at desc);
alter table public.admin_actions enable row level security;
create policy "admin_actions: admins read" on public.admin_actions
  for select using (public.is_admin());
grant select on public.admin_actions to authenticated;

create table public.promo_codes (
  code text primary key check (code ~ '^[A-Z0-9-]{4,32}$'),
  feature_key text references public.features (key) on delete cascade,
  plan_key text references public.plans (key) on delete cascade,
  days integer check (days is null or days > 0),
  discount_percent integer check (discount_percent is null or discount_percent between 1 and 100),
  play_offer_id text,
  valid_from timestamptz not null,
  valid_until timestamptz not null,
  max_redemptions integer check (max_redemptions is null or max_redemptions > 0),
  active boolean not null default true,
  constraint promo_codes_one_target check ((feature_key is null) <> (plan_key is null)),
  constraint promo_codes_window check (valid_until > valid_from)
);
-- Not readable by clients: redeem_promo (security definer) looks a code up by value.
alter table public.promo_codes enable row level security;

-- Right to a feature until valid_until (null = forever). Exactly one source reference.
create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  feature_key text not null references public.features (key),
  valid_until timestamptz,
  source text not null check (source in ('trial', 'subscription', 'promo', 'manual')),
  admin_action_id uuid references public.admin_actions (id),
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint entitlements_manual_has_action check (source <> 'manual' or admin_action_id is not null)
);
create index entitlements_user_feature_idx on public.entitlements (user_id, feature_key);
alter table public.entitlements enable row level security;
create policy "entitlements: owner reads" on public.entitlements
  for select using (public.is_active_user(user_id));
grant select on public.entitlements to authenticated;

-- One redemption per user per code; the entitlement it produced is linked both ways.
create table public.promo_redemptions (
  id uuid primary key default gen_random_uuid(),
  code text not null references public.promo_codes (code),
  user_id uuid not null references public.profiles (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  entitlement_id uuid not null references public.entitlements (id),
  unique (code, user_id)
);
alter table public.entitlements
  add column promo_redemption_id uuid references public.promo_redemptions (id)
  deferrable initially deferred;
alter table public.entitlements
  add constraint entitlements_promo_has_redemption
  check (source <> 'promo' or promo_redemption_id is not null);
alter table public.promo_redemptions enable row level security;
create policy "promo_redemptions: owner reads" on public.promo_redemptions
  for select using (public.is_active_user(user_id));
grant select on public.promo_redemptions to authenticated;

-- Reference seed (features mirror packages/shared FEATURE; trial days from the requirements).
insert into public.features (key, description) values
  ('core', 'Workouts, library, templates, progress'),
  ('voice', 'Voice assistant: grammar and model paths'),
  ('export', 'CSV export'),
  ('programs', 'Programs: cycles, rounds, periods');
insert into public.plans (key, name) values ('free', 'Free'), ('pro', 'Pro');
insert into public.plan_features (plan_key, feature_key) values
  ('free', 'core'), ('pro', 'core'), ('pro', 'voice'), ('pro', 'export'), ('pro', 'programs');
insert into public.trial_config (plan_key, days, granted_on) values ('pro', 7, 'account_created');
insert into public.trial_config (feature_key, days, granted_on) values ('voice', 3, 'first_use');
