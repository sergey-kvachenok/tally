import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// What the client roles may do on the objects of schema public, the schema the Data API exposes,
// after every migration, objects a later migration creates included (decisions/data-model.md,
// "Access and integrity"). It does not audit schema USAGE or CREATE, other schemas, the USAGE of
// types and domains, or large objects. The query is the one docs/setup.md runs on Supabase.

const CHECKS = join(import.meta.dirname, '..', 'checks');
const CHECK = join(CHECKS, 'client-privileges.sql');
const TABLES_WITHOUT_RLS = join(CHECKS, 'tables-without-rls.sql');

describe('the client privileges on the objects of public', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
  });
  afterAll(async () => db.close());

  it('are exactly the write path, the registration call and the read of the settings table', async () => {
    expect(await db.adminFile(CHECK)).toEqual([
      {
        kind: 'function',
        object: 'apply_commands(jsonb)',
        role: 'authenticated',
        privilege: 'EXECUTE',
      },
      {
        kind: 'function',
        object: 'register_device(uuid,jsonb)',
        role: 'authenticated',
        privilege: 'EXECUTE',
      },
      { kind: 'table', object: 'user_settings', role: 'authenticated', privilege: 'SELECT' },
    ]);
  });

  it('leave no table of public without row-level security', async () => {
    expect(await db.adminFile(TABLES_WITHOUT_RLS)).toEqual([]);
  });
});
