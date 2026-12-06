-- 0014: user_settings joins the LWW model of every other state table: client_ts is the device
-- clock of the last UpdateSettings, updated_at the server clock of the last write (sync pulls).

alter table public.user_settings add column client_ts timestamptz;
update public.user_settings set client_ts = updated_at where client_ts is null;
alter table public.user_settings
  alter column client_ts set not null,
  -- A new account's settings were never written by a command: the server clock stands in.
  alter column client_ts set default now();

select public.add_updated_at_trigger('user_settings');
