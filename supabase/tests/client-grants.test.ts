// One write path (0053): clients write no table, view or sequence directly but the device
// upsert, also for objects created after every migration (the harness grants like Supabase
// does by default, so a missing revoke of the defaults fails here).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';

/** Every write privilege a client role holds on a relation of public, as "name role op". */
const CLIENT_WRITES = `
  select c.relname || ' ' || r.role || ' ' || op as grant
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  cross join unnest(array['anon', 'authenticated']) r (role)
  cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) op
  where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p', 'f')
    and has_table_privilege(r.role, c.oid, op)
  order by 1`;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
});
afterAll(() => db.close());

const clientWrites = async (): Promise<string[]> =>
  (await db.admin<{ grant: string }>(CLIENT_WRITES)).map((row) => row.grant);

describe('client grants', () => {
  it('only the device upsert is granted, on every table and view', async () => {
    expect(await clientWrites()).toEqual([
      'devices authenticated INSERT',
      'devices authenticated UPDATE',
    ]);
    const policies = await db.admin<{ name: string }>(`
      select c.relname || ': ' || pol.polcmd::text as name from pg_policy pol
      join pg_class c on c.oid = pol.polrelid where pol.polcmd <> 'r' order by 1`);
    expect(policies.map((p) => p.name)).toEqual(['devices: a', 'devices: w']);
  });

  it('a table, a view and a sequence created after every migration grant clients no write', async () => {
    await db.admin('create table public.zz_probe (id int)');
    await db.admin('create view public.zz_probe_view as select id from public.zz_probe');
    await db.admin('create sequence public.zz_probe_seq');
    try {
      expect(await clientWrites()).toEqual([
        'devices authenticated INSERT',
        'devices authenticated UPDATE',
      ]);
      const [seq] = await db.admin<{ usage: boolean }>(
        `select has_sequence_privilege('anon', 'public.zz_probe_seq', 'USAGE')
           or has_sequence_privilege('authenticated', 'public.zz_probe_seq', 'USAGE') as usage`,
      );
      expect(seq?.usage).toBe(false);
    } finally {
      for (const drop of [
        'view public.zz_probe_view',
        'table public.zz_probe',
        'sequence public.zz_probe_seq',
      ]) {
        await db.admin(`drop ${drop}`);
      }
    }
  });

  it('a table the owner template sets up is readable, not writable', async () => {
    await db.admin('create table public.template_probe (id uuid primary key, user_id uuid)');
    await db.admin("select public.add_owner_policies('template_probe')");
    const [row] = await db.admin<{ reads: boolean; writes: boolean }>(`
      select has_table_privilege('authenticated', 'public.template_probe', 'SELECT') as reads,
        has_table_privilege('authenticated', 'public.template_probe', 'INSERT, UPDATE, DELETE')
          as writes`);
    expect(row).toEqual({ reads: true, writes: false });
    await db.admin('drop table public.template_probe');
  });
});
