import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb, migrationFiles } from './harness';

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
});
afterAll(() => db.close());

describe('migrations', () => {
  it('are numbered consecutively from 0001', () => {
    const numbers = migrationFiles().map((f) => Number(f.slice(0, 4)));
    expect(numbers).toEqual(numbers.map((_, i) => i + 1));
  });

  it('enable RLS on every public table', async () => {
    const rows = await db.admin<{ table_name: string }>(`
      select c.relname as table_name
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
      order by c.relname`);
    expect(rows.map((r) => r.table_name)).toEqual([]);
  });
});
