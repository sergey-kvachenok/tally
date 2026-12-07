-- 0048: the overtime signal of a timed set (requirements "Суперсеты, дропы, упражнения на
-- время", decision of 7 Dec 2026): past the target the phone signals every N seconds; null
-- turns the repeat off. UpdateSettings learns the field; everything else is unchanged.

alter table public.user_settings
  add column overtime_signal_sec integer default 10
    check (overtime_signal_sec is null or overtime_signal_sec > 0);

-- Settings: only the given fields change.
create or replace function public.apply_update_settings(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.user_settings;
  p jsonb := p_payload;
begin
  if not public.cmd_keys_valid(p, '{}', '{displayUnit,defaultRestSec,progressionEnabled,soundEnabled,vibrationEnabled,overtimeSignalSec,locale,theme,themeMode}', 1) then
    return 'invalid_payload';
  end if;
  if not exists (select 1 from public.user_settings where user_id = p_user_id) then
    return 'settings_not_found';
  end if;
  r := jsonb_populate_record(null::public.user_settings, public.cmd_snake_keys(p));
  update public.user_settings set
    display_unit = case when p ? 'displayUnit' then r.display_unit else display_unit end,
    default_rest_sec = case when p ? 'defaultRestSec' then r.default_rest_sec else default_rest_sec end,
    progression_enabled = case when p ? 'progressionEnabled' then r.progression_enabled else progression_enabled end,
    sound_enabled = case when p ? 'soundEnabled' then r.sound_enabled else sound_enabled end,
    vibration_enabled = case when p ? 'vibrationEnabled' then r.vibration_enabled else vibration_enabled end,
    overtime_signal_sec = case when p ? 'overtimeSignalSec' then r.overtime_signal_sec else overtime_signal_sec end,
    locale = case when p ? 'locale' then r.locale else locale end,
    theme = case when p ? 'theme' then r.theme else theme end,
    theme_mode = case when p ? 'themeMode' then r.theme_mode else theme_mode end,
    client_ts = greatest(client_ts, p_client_ts)
  where user_id = p_user_id;
  return null;
end;
$$;
