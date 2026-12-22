import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CLIENT_ROLES } from '../schema/client-roles';
import {
  checkDifference,
  type CheckRow,
  SECURITY_CHECKS,
  SECURITY_CHECKS_DIR,
  securityCheckSql,
} from '../schema/security-checks';
import { SchemaDb } from './harness';

// The checks of supabase/checks after every migration, with the expected rows the deployed project is
// held to (schema/security-checks.ts), whoever wrote the objects and objects a later migration creates
// included; then that each of them sees the breach it is there for.

const NO_DIFFERENCE = { missing: [], unexpected: [] };

const checkOf = (file: string) => {
  const check = SECURITY_CHECKS.find((candidate) => candidate.file === file);
  if (check === undefined) throw new Error(`${file} is not a listed check`);
  return check;
};

describe('the security checks', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
  });
  afterEach(async () => db.close());

  const differenceOf = async (file: string) => {
    const check = checkOf(file);
    return checkDifference(check, (await db.adminScript(securityCheckSql(check))) as CheckRow[]);
  };

  it('are every file of the folder, each once', () => {
    expect(SECURITY_CHECKS.map((check) => check.file).sort()).toEqual(
      readdirSync(SECURITY_CHECKS_DIR).sort(),
    );
  });

  it('list no client role of their own', () => {
    for (const file of readdirSync(SECURITY_CHECKS_DIR)) {
      const text = readFileSync(join(SECURITY_CHECKS_DIR, file), 'utf8');
      expect(
        CLIENT_ROLES.filter((role) => text.includes(`'${role}'`)),
        file,
      ).toEqual([]);
    }
  });

  it('answer the expected rows, every value as text', async () => {
    for (const check of SECURITY_CHECKS) {
      const { file } = check;
      const rows = await db.adminScript(securityCheckSql(check));
      expect(await differenceOf(file), file).toEqual(NO_DIFFERENCE);
      const values = rows.flatMap((row) => Object.values(row));
      expect(
        values.filter((value) => typeof value !== 'string'),
        file,
      ).toEqual([]);
    }
  });

  it.each([
    [
      'client-default-privileges.sql',
      'alter default privileges in schema public grant insert on tables to anon',
      { object_schema: 'public', object_type: 'r', grantee: 'anon', privilege: 'INSERT' },
    ],
    [
      'client-default-privileges.sql',
      'alter default privileges grant select on tables to public',
      { object_schema: 'every schema', object_type: 'r', grantee: 'PUBLIC', privilege: 'SELECT' },
    ],
    [
      'client-privileges.sql',
      'grant update (theme) on public.user_settings to authenticated',
      {
        kind: 'column',
        object: 'user_settings.theme',
        role: 'authenticated',
        privilege: 'UPDATE',
      },
    ],
    [
      'relations-not-owned-by-postgres.sql',
      'create role zz_other; alter table public.devices owner to zz_other',
      { relation: 'devices', owner: 'zz_other' },
    ],
    [
      'tables-without-rls.sql',
      'alter table public.devices disable row level security',
      { table_name: 'devices' },
    ],
    [
      'functions-without-pinned-search-path.sql',
      'alter function public.apply_commands(jsonb) reset search_path',
      { function_name: 'apply_commands(jsonb)' },
    ],
    [
      'security-definer-functions.sql',
      'alter function public.set_updated_at() security definer',
      { function_name: 'set_updated_at()' },
    ],
    [
      'client-role-attributes.sql',
      'alter role anon bypassrls',
      { role: 'anon', can_login: 'false', bypasses_rls: 'true', is_superuser: 'false' },
    ],
    [
      'client-role-attributes.sql',
      'alter role authenticated superuser',
      { role: 'authenticated', can_login: 'false', bypasses_rls: 'false', is_superuser: 'true' },
    ],
  ])('%s sees: %s', async (file, breach, row) => {
    for (const statement of breach.split('; ')) await db.admin(statement);
    expect((await differenceOf(file)).unexpected).toEqual([row]);
  });

  it('count how often a row comes, whatever its place', () => {
    const [a, b] = [{ relation: 'a' }, { relation: 'b' }];
    const check = { file: 'x.sql', title: 'x', expected: [a, b, b] };
    expect(checkDifference(check, [b, a, b])).toEqual(NO_DIFFERENCE);
    expect(checkDifference(check, [a, b])).toEqual({ missing: [b], unexpected: [] });
    expect(checkDifference(check, [a, a, b, b])).toEqual({ missing: [], unexpected: [a] });
  });

  it('miss an expected row that is gone', async () => {
    await db.admin('revoke select on public.user_settings from authenticated');
    expect((await differenceOf('client-privileges.sql')).missing).toEqual([
      { kind: 'table', object: 'user_settings', role: 'authenticated', privilege: 'SELECT' },
    ]);
  });
});
