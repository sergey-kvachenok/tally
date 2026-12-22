-- Takes out the refusals of refuse-waiting-command.sql. $1: the account's user id. $2: their command
-- ids. Run again, it returns no row: none is left.
delete from public.command_log
where user_id = $1::uuid
  and command_id = any ($2::uuid[])
  and refusal_reason = public.cmd_refusal('InvalidPayload')
returning command_id;
