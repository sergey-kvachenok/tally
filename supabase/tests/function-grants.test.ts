// Function grants (decisions/data-model.md): clients call only what a migration granted, and
// every function a policy or a view of public calls is executable by authenticated.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

/** Schema helpers that run only inside migrations or as triggers. */
const SCHEMA_HELPERS = [
  'handle_new_user',
  'set_updated_at',
  'add_updated_at_trigger',
  'add_owner_policies',
  'add_append_only_policies',
  'add_reference_policies',
];

const CLIENT_EXECUTABLE = `(has_function_privilege('authenticated', p.oid, 'execute')
  or has_function_privilege('anon', p.oid, 'execute'))`;

const PUBLIC_FUNCTIONS = `select p.proname from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`;

const COMMAND_LAYER = `${PUBLIC_FUNCTIONS}
  and (p.proname like 'apply\\_%' or p.proname like 'cmd\\_%') and p.proname <> 'apply_commands'`;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
});
afterAll(() => db.close());

describe('function grants', () => {
  it('no apply_ or cmd_ function but apply_commands is executable by clients', async () => {
    expect((await db.admin(COMMAND_LAYER)).length).toBeGreaterThan(20);
    expect(await db.admin(`${COMMAND_LAYER} and ${CLIENT_EXECUTABLE}`)).toEqual([]);
  });

  it('no schema helper is executable by clients', async () => {
    const helpers = `${PUBLIC_FUNCTIONS} and p.proname = any ($1)`;
    expect(await db.admin(helpers, [SCHEMA_HELPERS])).toHaveLength(SCHEMA_HELPERS.length);
    expect(await db.admin(`${helpers} and ${CLIENT_EXECUTABLE}`, [SCHEMA_HELPERS])).toEqual([]);
  });

  it('a function a later migration adds is not executable by clients unless granted', async () => {
    await db.admin(
      'create function public.cmd_test_later() returns int language sql as $$ select 1 $$',
    );
    expect(await db.admin(`${COMMAND_LAYER} and ${CLIENT_EXECUTABLE}`)).toEqual([]);
    await db.admin('drop function public.cmd_test_later()');
  });

  it('every function a policy or a public view calls is executable by authenticated', async () => {
    const called = `select distinct p.proname,
        has_function_privilege('authenticated', p.oid, 'execute') as granted
      from pg_depend d join pg_proc p on p.oid = d.refobjid
      where d.refclassid = 'pg_proc'::regclass and (
        d.classid = 'pg_policy'::regclass
        or (d.classid = 'pg_rewrite'::regclass and exists (
          select 1 from pg_rewrite r join pg_class c on c.oid = r.ev_class
          join pg_namespace n on n.oid = c.relnamespace
          where r.oid = d.objid and n.nspname = 'public' and c.relkind = 'v')))`;
    const rows = await db.admin<{ proname: string; granted: boolean }>(called);
    expect(rows.map((r) => r.proname)).toContain('is_active_user');
    expect(rows.filter((r) => !r.granted)).toEqual([]);
  });
});
