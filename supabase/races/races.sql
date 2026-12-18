-- Races of the write path on a real PostgreSQL (supabase/races/README.md): two client sessions
-- (dblink) of one account or of two, driven so their calls overlap, and the main session asserts
-- where each waits and what each answers. Any failed assertion raises, so psql stops non-zero.
-- races.input holds the accounts and the commands, built by the production factories
-- (race-script.ts).

create extension dblink with schema races;

create function races.input(entry text) returns jsonb language sql stable
return (select i.value from races.input i where i.name = entry);
create function races.id(entry text) returns uuid language sql stable
return (races.input(entry) #>> '{}')::uuid;

-- The bound of every wait of a check: this many polls, this far apart.
create function races.polls() returns integer language sql immutable return 200;
create function races.poll_seconds() returns double precision language sql immutable return 0.05;

create function races.check(condition boolean, what text) returns void language plpgsql as $$
begin
  if condition is not true then
    raise exception 'race check failed: %', what;
  end if;
end $$;

-- A client session of `account`: the client role with the account's subject, checked.
create function races.open(session text, account uuid) returns void language plpgsql as $$
declare
  who record;
begin
  perform races.dblink_connect(session, races.input('conninfo') #>> '{}');
  perform races.dblink_exec(session, pg_catalog.format('set role %I', races.input('client_role') #>> '{}'));
  perform t.claim from races.dblink(session, pg_catalog.format(
    'select pg_catalog.set_config(%L, %L, false)', races.input('jwt_sub_setting') #>> '{}', account))
    as t(claim text);
  select * into who from races.dblink(session, 'select current_user::text, auth.uid()')
    as t(role text, subject uuid);
  perform races.check(who.role = races.input('client_role') #>> '{}' and who.subject = account,
    session || ' is a client of its account');
end $$;

create function races.pid(session text) returns integer language sql
return (select t.pid from races.dblink(session, 'select pg_backend_pid()') as t(pid integer));

-- A call run to its end in a session; its answer.
create function races.call(session text, statement text) returns jsonb language sql
return (select t.answer from races.dblink(session, statement) as t(answer jsonb));

create function races.apply(commands jsonb) returns text language sql
return pg_catalog.format('select public.apply_commands(%L::jsonb)', commands);
create function races.register(device uuid, settings jsonb) returns text language sql
return pg_catalog.format('select public.register_device(%L::uuid, %L::jsonb)', device, settings);

-- Waits, within a bound, until the backend `waiter` waits for the lock of `account` held by the
-- backend `holder` and by nothing else. Pids are read before a query is sent: a busy session
-- cannot be asked.
create function races.wait_for_account_lock(waiter integer, account uuid, holder integer)
returns void language plpgsql as $$
declare
  key constant bigint := public.cmd_account_lock_key(account);
begin
  for attempt in 1..races.polls() loop
    if exists (
      select 1 from pg_catalog.pg_locks l
      where l.pid = waiter and not l.granted and l.locktype = 'advisory' and l.objsubid = 1
        and ((l.classid::bigint << 32) | l.objid::bigint) = key
    ) and pg_catalog.pg_blocking_pids(waiter) = array[holder] then
      return;
    end if;
    perform pg_catalog.pg_sleep(races.poll_seconds());
  end loop;
  raise exception 'race check failed: backend % never waited for the lock of % held by %',
    waiter, account, holder;
end $$;

-- The answer of a query sent to `session`, waited for within a bound.
create function races.answer_of(session text) returns jsonb language plpgsql as $$
declare
  answer jsonb;
begin
  for attempt in 1..races.polls() loop
    exit when races.dblink_is_busy(session) = 0;
    perform pg_catalog.pg_sleep(races.poll_seconds());
  end loop;
  perform races.check(races.dblink_is_busy(session) = 0, session || ' answers in time');
  select t.answer into answer from races.dblink_get_result(session) as t(answer jsonb);
  perform t.answer from races.dblink_get_result(session) as t(answer jsonb);
  return answer;
end $$;

-- The accounts: each with its registered phone and its first settings row, created as the
-- registration creates it.
do $$
declare
  account text;
begin
  foreach account in array array['u1', 'u2', 'u5', 'u6', 'u7'] loop
    insert into auth.users (id) values (races.id(account));
    insert into public.devices (id, user_id) values (races.id(account || '_device'), races.id(account));
    perform public.cmd_create_settings(races.id(account), races.input(account || '_settings'));
  end loop;
  foreach account in array array['u3', 'u4'] loop
    insert into auth.users (id) values (races.id(account));
  end loop;
end $$;

-- R1: a resend racing its send. B waits for the lock of the account A holds, then finds A's log
-- and answers duplicates; the rows are those of one application.
do $$
declare
  u constant uuid := races.id('u1');
  batch constant jsonb := races.input('r1_batch');
  first jsonb;
  second jsonb;
  holder integer;
  waiter integer;
begin
  perform races.open('r1a', u);
  perform races.open('r1b', u);
  holder := races.pid('r1a');
  waiter := races.pid('r1b');
  perform races.dblink_exec('r1a', 'begin');
  first := races.call('r1a', races.apply(batch));
  perform races.check(first = races.input('r1_applied'), 'R1: A applies');
  perform races.dblink_send_query('r1b', races.apply(batch));
  perform races.wait_for_account_lock(waiter, u, holder);
  perform races.dblink_exec('r1a', 'commit');
  second := races.answer_of('r1b');
  perform races.check(second = races.input('r1_duplicates'),
    'R1: B answers duplicates, got ' || second::text);
  perform races.check((select count(*) from public.command_log where user_id = u) = 2, 'R1: two log rows');
  perform races.check((select theme from public.user_settings where user_id = u) = 'night'
    and (select weight_unit from public.user_settings where user_id = u) = 'lb', 'R1: one application');
  perform races.dblink_disconnect('r1a');
  perform races.dblink_disconnect('r1b');
  raise notice 'R1 passed';
end $$;

-- R2: two batches of distinct commands at once. B waits for the account lock before it writes
-- anything, then applies after A: the rows of one batch after the other.
do $$
declare
  u constant uuid := races.id('u2');
  second jsonb;
  holder integer;
  waiter integer;
begin
  perform races.open('r2a', u);
  perform races.open('r2b', u);
  holder := races.pid('r2a');
  waiter := races.pid('r2b');
  perform races.dblink_exec('r2a', 'begin');
  perform races.call('r2a', races.apply(races.input('r2_first')));
  perform races.dblink_send_query('r2b', races.apply(races.input('r2_second')));
  perform races.wait_for_account_lock(waiter, u, holder);
  perform races.dblink_exec('r2a', 'commit');
  second := races.answer_of('r2b');
  perform races.check(second = races.input('r2_second_applied'),
    'R2: B applies after A, got ' || second::text);
  perform races.check((select count(*) from public.command_log where user_id = u) = 2, 'R2: two log rows');
  perform races.check((select theme from public.user_settings where user_id = u) = 'steel'
    and (select weight_unit from public.user_settings where user_id = u) = 'lb', 'R2: both batches');
  perform races.dblink_disconnect('r2a');
  perform races.dblink_disconnect('r2b');
  raise notice 'R2 passed';
end $$;

-- R3: two phones of a new account register at once. One becomes the open phone and its row the
-- settings; the other is answered not open and its row is never written.
do $$
declare
  u constant uuid := races.id('u3');
  second jsonb;
  holder integer;
  waiter integer;
begin
  perform races.open('r3a', u);
  perform races.open('r3b', u);
  holder := races.pid('r3a');
  waiter := races.pid('r3b');
  perform races.dblink_exec('r3a', 'begin');
  perform races.check(races.call('r3a', races.register(races.id('r3_phone_a'), races.input('r3_row_a')))
    = '{"open": true}', 'R3: A is the open phone');
  perform races.dblink_send_query('r3b', races.register(races.id('r3_phone_b'), races.input('r3_row_b')));
  perform races.wait_for_account_lock(waiter, u, holder);
  perform races.dblink_exec('r3a', 'commit');
  second := races.answer_of('r3b');
  perform races.check(second = '{"open": false}', 'R3: B is not the open phone, got ' || second::text);
  perform races.check((select device_id from public.account_phones where user_id = u) = races.id('r3_phone_a'),
    'R3: the open phone is A');
  perform races.check((select locale from public.user_settings where user_id = u) = 'ru',
    'R3: the settings are A''s row');
  perform races.dblink_disconnect('r3a');
  perform races.dblink_disconnect('r3b');
  raise notice 'R3 passed';
end $$;

-- R4: the same phone registers twice at once. Both are answered open; the first row stays.
do $$
declare
  u constant uuid := races.id('u4');
  phone constant uuid := races.id('r4_phone');
  second jsonb;
  holder integer;
  waiter integer;
begin
  perform races.open('r4a', u);
  perform races.open('r4b', u);
  holder := races.pid('r4a');
  waiter := races.pid('r4b');
  perform races.dblink_exec('r4a', 'begin');
  perform races.check(races.call('r4a', races.register(phone, races.input('r4_row_a'))) = '{"open": true}',
    'R4: A is the open phone');
  perform races.dblink_send_query('r4b', races.register(phone, races.input('r4_row_b')));
  perform races.wait_for_account_lock(waiter, u, holder);
  perform races.dblink_exec('r4a', 'commit');
  second := races.answer_of('r4b');
  perform races.check(second = '{"open": true}', 'R4: B is the open phone too, got ' || second::text);
  perform races.check((select count(*) from public.devices where user_id = u) = 1, 'R4: one device row');
  perform races.check((select locale from public.user_settings where user_id = u) = 'ru',
    'R4: the first row stays');
  perform races.dblink_disconnect('r4a');
  perform races.dblink_disconnect('r4b');
  raise notice 'R4 passed';
end $$;

-- R5: a statement timeout in the middle of a batch. A test-only trigger on the second command's
-- write, armed in the client's session only, asserts that the first command's row and log row are
-- there, then sleeps past the timeout: the call fails as 57014, nothing of it stays, and the batch
-- sent again, unarmed, applies. (The trigger stays: dropping it here would hold the table for the
-- whole of this session's transaction.)
do $r5$
begin
  execute pg_catalog.format($sql$
    create function races.r5_probe() returns trigger language plpgsql as $f$
    begin
      if new.user_id = %L and new.theme = %L
        and pg_catalog.current_setting('races.r5_armed', true) = 'on' then
        if (select s.theme from public.user_settings s where s.user_id = new.user_id) <> %L
          or (select count(*) from public.command_log l where l.user_id = new.user_id) <> 1 then
          raise exception 'R5: the first command is not visible before the sleep';
        end if;
        perform pg_catalog.pg_sleep(30);
      end if;
      return new;
    end $f$
  $sql$, races.id('u5'), races.input('r5_second_theme') #>> '{}',
    races.input('r5_first_theme') #>> '{}');
  create trigger r5_probe before update on public.user_settings
    for each row execute function races.r5_probe();
end $r5$;

do $$
declare
  u constant uuid := races.id('u5');
  batch constant jsonb := races.input('r5_batch');
  failure text := 'none';
  answer jsonb;
begin
  perform races.open('r5', u);
  perform races.dblink_exec('r5', 'set statement_timeout = ''1s''');
  perform races.dblink_exec('r5', 'set races.r5_armed = ''on''');
  begin
    answer := races.call('r5', races.apply(batch));
  exception when query_canceled or others then
    -- OTHERS alone never catches a cancellation; dblink raises the remote SQLSTATE.
    failure := sqlstate;
  end;
  perform races.check(failure = races.input('query_canceled') #>> '{}', 'R5: the call times out, got ' || failure || ' '
    || coalesce(answer::text, ''));
  perform races.check((select theme from public.user_settings where user_id = u) = 'chalk',
    'R5: the settings are as before');
  perform races.check(not exists (select 1 from public.command_log where user_id = u), 'R5: no log row');
  perform races.dblink_exec('r5', 'reset races.r5_armed');
  perform races.dblink_exec('r5', 'reset statement_timeout');
  answer := races.call('r5', races.apply(batch));
  perform races.check(answer = races.input('r5_applied'),
    'R5: the resend applies, got ' || answer::text);
  perform races.check((select theme from public.user_settings where user_id = u) = 'steel',
    'R5: the resend wrote');
  perform races.dblink_disconnect('r5');
  raise notice 'R5 passed';
end $$;

-- R6: two accounts send the same command id from the same phone id at once. Neither waits for
-- the other, and each gets its own result.
do $$
declare
  a constant uuid := races.id('u6');
  b constant uuid := races.id('u7');
  second jsonb;
begin
  perform races.open('r6a', a);
  perform races.open('r6b', b);
  perform races.dblink_exec('r6a', 'begin');
  perform races.call('r6a', races.apply(races.input('r6_batch_a')));
  perform races.dblink_send_query('r6b', races.apply(races.input('r6_batch_b')));
  second := races.answer_of('r6b');
  perform races.check(second = races.input('r6_applied'),
    'R6: B applies its own command while A is open, got ' || second::text);
  perform races.dblink_exec('r6a', 'commit');
  perform races.check((select count(*) from public.command_log
    where command_id = races.id('r6_command') and user_id = a and refusal_reason is null) = 1
    and (select count(*) from public.command_log
    where command_id = races.id('r6_command') and user_id = b and refusal_reason is null) = 1,
    'R6: each account logs its own command, applied');
  perform races.check((select theme from public.user_settings where user_id = a) = 'night'
    and (select theme from public.user_settings where user_id = b) = 'clay',
    'R6: each account holds its own change');
  perform races.dblink_disconnect('r6a');
  perform races.dblink_disconnect('r6b');
  raise notice 'R6 passed';
end $$;

-- R7: both entry points take the account's lock before they read their arguments: a malformed
-- call waits for the account's lock held by another call, and only then is refused.
do $$
declare
  u constant uuid := races.id('u2');
  holder integer;
  waiter integer;
  failure text;
  malformed text;
begin
  perform races.open('r7a', u);
  perform races.open('r7b', u);
  holder := races.pid('r7a');
  waiter := races.pid('r7b');
  perform races.dblink_exec('r7a', 'begin');
  perform races.call('r7a', races.apply('[]'::jsonb));
  foreach malformed in array array[
    'select public.apply_commands(null)',
    'select public.register_device(null, null)'
  ] loop
    perform races.dblink_send_query('r7b', malformed);
    perform races.wait_for_account_lock(waiter, u, holder);
    perform races.dblink_exec('r7a', 'commit');
    failure := 'none';
    begin
      perform races.answer_of('r7b');
    exception when others then
      failure := sqlstate;
    end;
    perform races.check(races.input('refused_arguments') ? failure,
      'R7: refused after the wait, got ' || failure);
    perform races.dblink_disconnect('r7b');
    perform races.open('r7b', u);
    waiter := races.pid('r7b');
    perform races.dblink_exec('r7a', 'begin');
    perform races.call('r7a', races.apply('[]'::jsonb));
  end loop;
  perform races.dblink_exec('r7a', 'rollback');
  perform races.dblink_disconnect('r7a');
  perform races.dblink_disconnect('r7b');
  raise notice 'R7 passed';
end $$;
