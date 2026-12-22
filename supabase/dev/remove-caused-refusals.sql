-- Takes out the refusals of refuse-waiting-command.sql. $1: their command ids. Run again, it returns
-- no row: none is left.
delete from public.command_log
where command_id = any ($1::uuid[]) and refusal_reason = public.cmd_refusal('InvalidPayload')
returning command_id;
