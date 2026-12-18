import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

// The functions of schema public after every migration, whoever wrote them: each pins its
// search_path, and only the client entry points run with their owner's rights. The queries are
// the ones docs/setup.md runs on Supabase.

const CHECKS = join(import.meta.dirname, '..', 'checks');

describe('the functions of public', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
  });
  afterAll(async () => db.close());

  it('all pin their search_path', async () => {
    expect(await db.adminFile(join(CHECKS, 'functions-without-pinned-search-path.sql'))).toEqual(
      [],
    );
  });

  it('run with their owner rights only for the client entry points', async () => {
    expect(await db.adminFile(join(CHECKS, 'security-definer-functions.sql'))).toEqual([
      { function_name: 'apply_commands(jsonb)' },
      { function_name: 'register_device(uuid,jsonb)' },
    ]);
  });
});
