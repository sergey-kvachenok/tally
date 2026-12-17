-- 0003: the phones an account has registered and the one it is open on
-- (decisions/account.md, "One open phone per account"). Both tables are server metadata: no
-- client reads or writes them, the phone only calls register_device, so their columns are
-- written here and no row schema in TypeScript holds them.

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

-- The caller registers a phone of its own: the device row if absent, and the open phone when
-- the account has none recorded (no row, or a null pointer). A phone registering while another
-- is recorded changes nothing about the open phone. Idempotent: a repeat writes nothing and
-- answers the same. The answer is whether this device is the open phone.
create function public.register_device(device_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller constant uuid := auth.uid();
  open_device uuid;
begin
  if caller is null then
    raise exception using errcode = '42501', message = 'register_device needs a signed-in caller';
  end if;
  if register_device.device_id is null then
    raise exception using errcode = '22004', message = 'register_device needs a device id';
  end if;
  insert into public.devices (id, user_id)
  values (register_device.device_id, caller)
  on conflict do nothing;
  insert into public.account_phones as recorded (user_id, device_id)
  values (caller, register_device.device_id)
  on conflict (user_id) do update set device_id = excluded.device_id
  where recorded.device_id is null;
  select recorded.device_id into open_device
  from public.account_phones as recorded
  where recorded.user_id = caller;
  return pg_catalog.jsonb_build_object(
    'open', open_device is not distinct from register_device.device_id
  );
end;
$$;
revoke all on function public.register_device(uuid) from public, anon, authenticated;
grant execute on function public.register_device(uuid) to authenticated;
