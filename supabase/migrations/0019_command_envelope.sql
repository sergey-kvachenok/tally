-- 0019: the envelope side of apply_commands (0020): batch cap, implemented kinds, safe casts,
-- the loggable-envelope check, result entries, dispatch by kind and the replay answer.

-- Batch cap; the Edge Function refuses larger bodies with the same number
-- (functions/apply_commands/constants.ts, asserted equal by tests/apply-commands-access.test.ts).
create or replace function public.cmd_max_batch()
returns integer
language sql
immutable
as $$ select 500 $$;

-- The kinds with a SQL applier: IMPLEMENTED_KINDS of packages/shared (asserted equal by tests).
create or replace function public.cmd_implemented_kinds()
returns text[]
language sql
immutable
as $$
  select '{StartWorkout,DiscardWorkout,ClaimWorkout,FinishWorkout,ReopenWorkout,LogSet,UnlogSet,EditSet,StartSet,AddSet,DeleteSet,RestoreSet,LogUiEvent,UpdateSettings}'::text[];
$$;

create or replace function public.cmd_try_uuid(t text)
returns uuid
language plpgsql
immutable
as $$
begin
  return t::uuid;
exception when data_exception then
  return null;
end;
$$;

create or replace function public.cmd_try_timestamptz(t text)
returns timestamptz
language plpgsql
stable
as $$
begin
  return t::timestamptz;
exception when data_exception then
  return null;
end;
$$;

-- An envelope command_log can hold: without it a command is refused and not logged.
create or replace function public.cmd_envelope_loggable(c jsonb)
returns boolean
language sql
stable
as $$
  select jsonb_typeof(c) = 'object'
    and public.cmd_try_uuid(c ->> 'commandId') is not null
    and public.cmd_try_uuid(c ->> 'deviceId') is not null
    and public.cmd_try_timestamptz(c ->> 'clientTs') is not null
    and jsonb_typeof(c -> 'kind') = 'string'
    and char_length(c ->> 'kind') between 1 and 60
    and coalesce(c ->> 'source' in ('ui', 'notification', 'voice'), false)
    and coalesce(c ->> 'priority' in ('normal', 'low'), false)
    and jsonb_typeof(c -> 'payload') = 'object';
$$;

-- One result entry; refusalReason and duplicate appear only when they apply.
create or replace function public.cmd_result(
  p_command_id jsonb, p_refusal text, p_duplicate boolean default false)
returns jsonb
language sql
immutable
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'commandId', p_command_id,
    'result', case when p_refusal is null then 'applied' else 'refused' end,
    'refusalReason', p_refusal,
    'duplicate', case when p_duplicate then true end));
$$;

-- narrowCommand + APPLIERS: unknown kind first, then the strict envelope, then the kind.
create or replace function public.cmd_apply_kind(p_user_id uuid, c jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  d uuid := (c ->> 'deviceId')::uuid;
  t timestamptz := (c ->> 'clientTs')::timestamptz;
  p jsonb := c -> 'payload';
begin
  if not (c ->> 'kind') = any (public.cmd_implemented_kinds()) then
    return 'kind_not_implemented';
  end if;
  if not public.cmd_keys_valid(c, '{commandId,kind,clientTs,deviceId,source,priority,payload}') then
    return 'invalid_payload';
  end if;
  return case c ->> 'kind'
    when 'StartWorkout' then public.apply_start_workout(p_user_id, d, t, p)
    when 'DiscardWorkout' then public.apply_discard_workout(p_user_id, d, t, p)
    when 'ClaimWorkout' then public.apply_claim_workout(p_user_id, d, t, p)
    when 'FinishWorkout' then public.apply_finish_workout(p_user_id, d, t, p)
    when 'ReopenWorkout' then public.apply_reopen_workout(p_user_id, d, t, p)
    when 'LogSet' then public.apply_log_set(p_user_id, d, t, p)
    when 'UnlogSet' then public.apply_unlog_set(p_user_id, d, t, p)
    when 'EditSet' then public.apply_edit_set(p_user_id, d, t, p)
    when 'StartSet' then public.apply_start_set(p_user_id, d, t, p)
    when 'AddSet' then public.apply_add_set(p_user_id, d, t, p)
    when 'DeleteSet' then public.apply_delete_set(p_user_id, d, t, p)
    when 'RestoreSet' then public.apply_restore_set(p_user_id, d, t, p)
    when 'LogUiEvent' then public.apply_log_ui_event(p_user_id, d, t, p)
    when 'UpdateSettings' then public.apply_update_settings(p_user_id, d, t, p)
    else 'kind_not_implemented'
  end;
end;
$$;

-- A command id already in the log: the same user, kind and payload is a replay (its stored
-- result, nothing changes); anything else reuses the id and is refused without a log row.
create or replace function public.cmd_replay_result(p_user_id uuid, c jsonb)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when l.user_id = p_user_id and l.kind = c ->> 'kind' and l.payload -> 'payload' = c -> 'payload'
      then public.cmd_result(c -> 'commandId', l.refusal_reason, true)
    else public.cmd_result(c -> 'commandId', 'command_id_reused')
  end
  from public.command_log l
  where l.command_id = (c ->> 'commandId')::uuid;
$$;
