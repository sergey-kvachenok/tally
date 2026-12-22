-- Makes apply_commands refuse one command that still waits on a phone: the log then says it was
-- refused before, and the server answers from the log (docs/setup.md, "Causing a refused change on
-- dev"). Never on production. $1: the account's user id. $2: the command's envelope, as the phone's
-- outbox holds it.
insert into public.command_log
  (user_id, command_id, device_id, kind, source, client_ts, envelope, refusal_reason)
select
  $1::uuid,
  (sent.command ->> 'commandId')::uuid,
  (sent.command ->> 'deviceId')::uuid,
  sent.command ->> 'kind',
  sent.command ->> 'source',
  (sent.command ->> 'clientTs')::timestamptz,
  sent.command,
  public.cmd_refusal('InvalidPayload')
from (select $2::jsonb as command) as sent
returning command_id;
