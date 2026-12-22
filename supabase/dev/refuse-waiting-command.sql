-- Makes apply_commands refuse one command that still waits on a phone: the log then says it was
-- refused before, and the server answers from the log (docs/setup.md, "Causing a refused change on
-- dev"). Never on production. $1: the account's user id. $2: the command's envelope, as the phone's
-- outbox holds it; the log keeps it as it is, and its fields are read as apply_commands reads them.
insert into public.command_log
  (user_id, command_id, device_id, kind, source, client_ts, envelope, refusal_reason)
select
  $1::uuid,
  (sent.command_id #>> '{}')::uuid,
  (sent.device_id #>> '{}')::uuid,
  sent.kind #>> '{}',
  sent.source #>> '{}',
  (sent.client_ts #>> '{}')::timestamptz,
  $2::jsonb,
  public.cmd_refusal('InvalidPayload')
from public.cmd_envelope_of($2::jsonb) as sent
returning command_id;
