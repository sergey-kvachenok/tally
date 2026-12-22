import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { readMigrations, renderMigrations } from '../schema/migration-blocks';
import { createTableSql } from '../schema/postgres-ddl';
import { SERVER_SCHEMA } from '../schema/server-schema';
import { SERVER_TABLE_SHAPES } from '../schema/server-tables';
import { SchemaDb } from './harness';

// Two checks that a server table's shape has not left its row schema. The catalog comparison
// holds for good: after every migration replays, each table has exactly the columns, types,
// nullability and row-local checks its row schema renders now, whatever migrations got it there.
// The block comparison is the convenience before the first install, while migrations are
// rewritten (.claude/rules/supabase.md, "Migrations").

/** A schema the current rendering is created in, to read it back in the catalog's own words. */
const SPEC_SCHEMA = 'shape_spec';

const COLUMNS_SQL = `
  select a.attname as name, pg_catalog.format_type(a.atttypid, a.atttypmod) as type,
    a.attnotnull as not_null
  from pg_catalog.pg_attribute a
  where a.attrelid = pg_catalog.to_regclass($1) and a.attnum > 0 and not a.attisdropped
  order by a.attname`;
/** The checks, and the key and the reference where the shape itself gives one (the catalog's tables). */
const CHECKS_SQL = `
  select c.conname as name, 
    pg_catalog.replace(pg_catalog.pg_get_constraintdef(c.oid), '${SPEC_SCHEMA}.', '') as definition
  from pg_catalog.pg_constraint c
  where c.conrelid = pg_catalog.to_regclass($1) and (c.contype = 'c' or c.contype = 'p' and $2 or c.contype = 'f' and $3)
  order by c.conname`;

describe('the generated blocks of the migrations', () => {
  it('are the ones the row schemas render', () => {
    const committed = readMigrations();
    for (const [index, file] of renderMigrations(committed).entries()) {
      expect(committed[index]?.text, `${file.name} is stale: regenerate it`).toBe(file.text);
    }
  });
});

describe('the replayed server tables', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin(`create schema ${SPEC_SCHEMA}`);
    for (const shape of SERVER_TABLE_SHAPES) {
      await db.admin(createTableSql(SPEC_SCHEMA, shape.name, shape.columns, shape.parent));
    }
  });
  afterAll(async () => db.close());

  it.each(
    SERVER_TABLE_SHAPES.map(
      ({ name, columns, parent }) =>
        [name, columns.some((column) => column.primaryKey), parent !== undefined] as const,
    ),
  )(
    '%s has the columns, checks, key and reference of its shape',
    async (table, hasKey, hasParent) => {
      const replayed = `${SERVER_SCHEMA}.${table}`;
      const spec = `${SPEC_SCHEMA}.${table}`;
      const columns = await db.admin(COLUMNS_SQL, [replayed]);
      expect(columns.length, `${replayed} is missing`).toBeGreaterThan(0);
      expect(columns).toEqual(await db.admin(COLUMNS_SQL, [spec]));
      expect(await db.admin(CHECKS_SQL, [replayed, hasKey, hasParent])).toEqual(
        await db.admin(CHECKS_SQL, [spec, hasKey, hasParent]),
      );
    },
  );
});
