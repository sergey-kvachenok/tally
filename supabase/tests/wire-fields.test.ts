import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { WIRE_RECORDS, type WireFieldRow, wireFieldRows } from '../schema/wire-fields';
import { SchemaDb } from './harness';

// The map of the wire keys has one owner, the shared schemas (supabase/schema/wire-fields.ts).
// After every migration replays, the map and the record types the write path reads are exactly
// what those schemas render now, whatever migrations got them there; the block comparison of
// table-shape.test.ts is the convenience while migrations are rewritten.

const RECORD_ATTRIBUTES_SQL = `
  select a.attname::text as name, pg_catalog.format_type(a.atttypid, a.atttypmod) as type
  from pg_catalog.pg_attribute a
  join pg_catalog.pg_type t on t.typrelid = a.attrelid
  where t.oid = pg_catalog.to_regtype($1) and a.attnum > 0 and not a.attisdropped
  order by a.attnum`;

const byKey = (rows: readonly WireFieldRow[]) =>
  [...rows].sort((a, b) =>
    `${a.object}.${a.variant ?? ''}.${a.field}`.localeCompare(
      `${b.object}.${b.variant ?? ''}.${b.field}`,
    ),
  );

describe('the replayed map of the wire keys', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
  });
  afterAll(async () => db.close());

  it('is the one the shared schemas render', async () => {
    const replayed = (await db.admin('select * from public.cmd_wire_fields()')) as WireFieldRow[];
    expect(byKey(replayed)).toEqual(byKey(wireFieldRows()));
  });

  it.each(WIRE_RECORDS.map((record) => record.name))(
    'gives the record type %s every column of its object, in order of first use',
    async (object) => {
      const columns = [
        ...new Set(
          wireFieldRows()
            .filter((row) => row.object === object)
            .map((row) => row.column_name),
        ),
      ];
      const attributes = await db.admin(RECORD_ATTRIBUTES_SQL, [`public.${object}`]);
      expect(attributes.map((row) => row.name)).toEqual(columns);
      // Raw JSON values: a record type converts nothing.
      expect(new Set(attributes.map((row) => row.type))).toEqual(new Set(['jsonb']));
    },
  );
});
