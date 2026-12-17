import { describe, expect, it } from 'vitest';

import { migrateLocalDb } from './migrate';
import { LOCAL_MIGRATIONS } from './migrations';
import type { ColumnSpec } from './schema/column-spec';
import { SQLITE_TYPE } from './schema/ddl';
import { LOCAL_TABLE_SHAPES } from './schema/local-tables';
import { openNodeLocalDb } from './testing/node-local-db';

type TableInfo = { name: string; type: string; notnull: number; pk: number; dflt_value: unknown };

const expectedColumn = (column: ColumnSpec) => ({
  name: column.name,
  type: SQLITE_TYPE[column.kind],
  notnull: column.nullable ? 0 : 1,
  pk: column.primaryKey ? 1 : 0,
  dflt_value: null,
});

describe('local SQLite migrations', () => {
  it('apply from scratch once; a second run is a no-op recorded by user_version', () => {
    const db = openNodeLocalDb();
    expect(migrateLocalDb(db)).toBe(LOCAL_MIGRATIONS.length);
    expect(migrateLocalDb(db)).toBe(LOCAL_MIGRATIONS.length);
  });

  it('replayed, give every phone table exactly the columns its row schema owns, and no other table', () => {
    const db = openNodeLocalDb();
    migrateLocalDb(db);
    const tables = db
      .all("select name from sqlite_master where type = 'table' order by name")
      .map((row) => row.name);
    expect(tables).toEqual(LOCAL_TABLE_SHAPES.map((table) => table.name).sort());
    for (const table of LOCAL_TABLE_SHAPES) {
      const columns = (db.all(`PRAGMA table_info(${table.name})`) as unknown as TableInfo[]).map(
        ({ name, type, notnull, pk, dflt_value }) => ({ name, type, notnull, pk, dflt_value }),
      );
      expect(columns, table.name).toEqual(table.columns.map(expectedColumn));
    }
  });
});
