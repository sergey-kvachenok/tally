-- 0002: the user's settings (requirements 8), one row per account. Its columns, types and checks
-- are rendered from the stored row schema (ROW_SCHEMAS in packages/shared); the SQL after the
-- block adds the key, the reference to the account, the clocks the server keeps and the access
-- of clients. The key is named in TypeScript too (TABLE_KEY) until the client's metadata is
-- generated from SQL (decisions/deliberate-twins.md, Removal, "Row-change allowlist").

-- generated:begin user_settings (rendered from its Zod row schema; never edit by hand)
create table public.user_settings (
  user_id uuid not null,
  locale text not null constraint user_settings_locale_check check (locale in ('ru', 'en', 'pl')),
  theme text not null constraint user_settings_theme_check check (theme in ('chalk', 'clay', 'steel', 'night')),
  theme_mode text not null constraint user_settings_theme_mode_check check (theme_mode in ('system', 'light', 'dark')),
  timer_signal text not null constraint user_settings_timer_signal_check check (timer_signal in ('vibration', 'sound')),
  weight_unit text not null constraint user_settings_weight_unit_check check (weight_unit in ('kg', 'lb')),
  distance_unit text not null constraint user_settings_distance_unit_check check (distance_unit in ('km', 'mi')),
  rest_timer_enabled boolean not null,
  default_rest_sec integer not null constraint user_settings_default_rest_sec_check check (default_rest_sec = 0 or default_rest_sec >= 5),
  client_ts timestamptz not null constraint user_settings_client_ts_check check (client_ts = pg_catalog.date_trunc('milliseconds', client_ts)),
  updated_at timestamptz not null constraint user_settings_updated_at_check check (updated_at = pg_catalog.date_trunc('milliseconds', updated_at)),
  created_at timestamptz not null constraint user_settings_created_at_check check (created_at = pg_catalog.date_trunc('milliseconds', created_at))
);
-- generated:end user_settings

alter table public.user_settings
  add constraint user_settings_pkey primary key (user_id),
  add constraint user_settings_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete cascade,
  alter column created_at set default pg_catalog.date_trunc('milliseconds', pg_catalog.now());

create trigger user_settings_updated_at
  before insert or update on public.user_settings
  for each row execute function public.set_updated_at();

-- Clients read their own row and write none: state changes only through the write path
-- (decisions/data-model.md, "One write path").
alter table public.user_settings enable row level security;
revoke all on table public.user_settings from public, anon, authenticated;
grant select on table public.user_settings to authenticated;
create policy user_settings_owner_read on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);
