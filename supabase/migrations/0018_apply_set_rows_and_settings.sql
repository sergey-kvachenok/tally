-- 0018: apply_<kind> for set rows (add, delete, restore), UI events and settings (contract
-- in 0016).

-- "+ set": a new pending row with its plan.
create or replace function public.apply_add_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId,setNo,roundNo,setType,typeSource,inputUnit,plannedWeightKg,plannedReps,plannedSeconds,plannedRestSec}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_new_set_refusal(p_user_id, (p_payload ->> 'setId')::uuid,
    (p_payload ->> 'workoutExerciseId')::uuid, (p_payload ->> 'setNo')::integer);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_insert_set(p_user_id,
    (p_payload - 'setId') || jsonb_build_object('id', p_payload -> 'setId', 'status', 'pending'),
    p_client_ts);
  return null;
end;
$$;

-- Remove a set at once; numbers of the other sets stay as they are.
create or replace function public.apply_delete_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_refusal text;
begin
  if not public.cmd_keys_valid(p_payload, '{setId,workoutExerciseId}') then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_set_refusal(p_user_id, p_payload);
  if v_refusal is not null then
    return v_refusal;
  end if;
  delete from public.sets where id = (p_payload ->> 'setId')::uuid;
  return null;
end;
$$;

-- Undo of DeleteSet: the full row snapshot comes back field for field.
create or replace function public.apply_restore_set(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_set jsonb := p_payload -> 'set';
  v_refusal text;
begin
  if not (public.cmd_keys_valid(p_payload, '{set}')
      and public.cmd_keys_valid(v_set, '{id,userId,createdAt,updatedAt,clientTs,workoutExerciseId,setNo,roundNo,setType,typeSource,status,plannedWeightKg,plannedReps,plannedSeconds,startedAt,doneAt,restOverrunSec}' || public.cmd_set_value_keys())) then
    return 'invalid_payload';
  end if;
  v_refusal := public.cmd_new_set_refusal(p_user_id, (v_set ->> 'id')::uuid,
    (v_set ->> 'workoutExerciseId')::uuid, (v_set ->> 'setNo')::integer);
  if v_refusal is not null then
    return v_refusal;
  end if;
  perform public.cmd_insert_set(p_user_id, v_set, p_client_ts);
  return null;
end;
$$;

-- Telemetry: one append-only ui_events row; the device comes from the envelope.
create or replace function public.apply_log_ui_event(
  p_user_id uuid, p_device_id uuid, p_client_ts timestamptz, p_payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.ui_events;
begin
  if not public.cmd_keys_valid(p_payload, '{eventId,kind,screen,element,occurredAt}') then
    return 'invalid_payload';
  end if;
  r := jsonb_populate_record(null::public.ui_events, public.cmd_snake_keys(p_payload));
  insert into public.ui_events (id, user_id, device_id, kind, screen, element, occurred_at)
  values ((p_payload ->> 'eventId')::uuid, p_user_id, p_device_id, r.kind, r.screen, r.element,
    r.occurred_at);
  return null;
end;
$$;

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
  if not public.cmd_keys_valid(p, '{}', '{displayUnit,defaultRestSec,progressionEnabled,soundEnabled,vibrationEnabled,locale,theme,themeMode}', 1) then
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
    locale = case when p ? 'locale' then r.locale else locale end,
    theme = case when p ? 'theme' then r.theme else theme end,
    theme_mode = case when p ? 'themeMode' then r.theme_mode else theme_mode end,
    client_ts = greatest(client_ts, p_client_ts)
  where user_id = p_user_id;
  return null;
end;
$$;
