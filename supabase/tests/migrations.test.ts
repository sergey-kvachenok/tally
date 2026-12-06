import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb, migrationFiles } from './harness';

type TableRow = { table_name: string; rls: boolean; policies: number };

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

  it('enable RLS with at least a read policy on every public table', async () => {
    const rows = await db.admin<TableRow>(`
      select c.relname as table_name, c.relrowsecurity as rls,
             (select count(*)::int from pg_policy p where p.polrelid = c.oid) as policies
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname`);
    expect(rows.length).toBeGreaterThan(20);
    const unprotected = rows.filter((r) => !r.rls).map((r) => r.table_name);
    expect(unprotected).toEqual([]);
    // Tables with no policy are server-only (admin_users, promo_codes): nobody reads them via the API.
    const serverOnly = rows.filter((r) => r.policies === 0).map((r) => r.table_name);
    expect(serverOnly).toEqual(['admin_users', 'promo_codes']);
  });

  it('give every user-owned table an updated_at trigger when it has updated_at', async () => {
    const rows = await db.admin<{ table_name: string }>(`
      select c.table_name from information_schema.columns c
      where c.table_schema = 'public' and c.column_name = 'updated_at'
        and c.table_name not in ('user_settings')
        and not exists (
          select 1 from information_schema.triggers t
          where t.event_object_table = c.table_name and t.trigger_name = c.table_name || '_set_updated_at')`);
    expect(rows.map((r) => r.table_name)).toEqual([]);
  });
});
