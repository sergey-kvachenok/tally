-- 0003: the phones an account has registered and the one it is open on
-- (decisions/account.md, "One open phone per account"). Both tables are server metadata: no
-- client reads or writes them, the phone only calls register_device (0005_write_path.sql), so
-- their columns are written here and no row schema in TypeScript holds them.

create table public.devices (
  id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  constraint devices_pkey primary key (id, user_id)
);

-- Null device_id: the account is open on no phone.
create table public.account_phones (
  user_id uuid not null primary key references auth.users (id) on delete cascade,
  device_id uuid,
  constraint account_phones_device_fkey
    foreign key (device_id, user_id) references public.devices (id, user_id)
);

alter table public.devices enable row level security;
alter table public.account_phones enable row level security;
revoke all on table public.devices, public.account_phones from public, anon, authenticated;
