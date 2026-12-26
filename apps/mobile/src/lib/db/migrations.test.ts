import type { ColumnSpec } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from './local-db';
import { migrateLocalDb } from './migrate';
import { LOCAL_MIGRATIONS } from './migrations';
import { columnCheckSql, rowRuleSql } from './schema/check-sql';
import { type IndexSpec, type ReferenceSpec, SQLITE_TYPE, type TableSpec } from './schema/ddl';
import { LOCAL_INDEXES, LOCAL_TABLES } from './schema/local-tables';
import { countingDb } from './testing/counting-db';
import { openNodeLocalDb } from './testing/node-local-db';

// The replayed migrations against what the owners declare: every table, column, check, reference and
// index. The SQLite types themselves are checked apart, by literal examples (sqlite-read-model.test.ts),
// and what the checks and the references refuse, by wrong writes (refused-writes.test.ts).

type TableInfo = { name: string; type: string; notnull: number; pk: number; dflt_value: unknown };
type IndexList = { name: string; unique: number; origin: string; partial: number };
/** The name is null for what is not a column. */
type IndexInfo = { seqno: number; name: string | null };

/** CREATE INDEX statements, not the indexes SQLite adds for a primary key. */
const CREATED_INDEX = 'c';

/** SQLite counts the columns of a key from 1; 0 is a column outside it. */
const keyPosition = (column: ColumnSpec, columns: readonly ColumnSpec[]): number =>
  columns.filter((candidate) => candidate.primaryKey).indexOf(column) + 1;

const expectedColumn = (column: ColumnSpec, _: number, columns: readonly ColumnSpec[]) => ({
  name: column.name,
  type: SQLITE_TYPE[column.kind],
  notnull: column.nullable ? 0 : 1,
  pk: keyPosition(column, columns),
  dflt_value: null,
});

const replayedColumns = (db: LocalDb, table: string) =>
  (db.all(`PRAGMA table_info(${table})`) as unknown as TableInfo[]).map(
    ({ name, type, notnull, pk, dflt_value }) => ({ name, type, notnull, pk, dflt_value }),
  );

const madeBy = (db: LocalDb, name: string): string =>
  String(db.all('select sql from sqlite_master where name = ?', [name])[0]?.sql);

/** Every CHECK a table was made with: SQLite has no other list of them. */
const replayedChecks = (db: LocalDb, table: string): readonly string[] =>
  madeBy(db, table)
    .split('\n')
    .flatMap((line) => /CHECK \((.*)\),?$/.exec(line)?.[1] ?? []);

const declaredChecks = ({ columns, rules }: TableSpec): readonly string[] => [
  ...columns.map(columnCheckSql),
  ...rules.map((rule) => rowRuleSql(rule, columns)),
];

type ForeignKey = { table: string; from: string; to: string; on_delete: string };

const replayedReferences = (db: LocalDb, table: string): readonly ReferenceSpec[] =>
  (db.all(`PRAGMA foreign_key_list(${table})`) as unknown as ForeignKey[])
    .map((key) => ({
      column: key.from,
      toTable: key.table,
      toColumn: key.to,
      cascades: key.on_delete === 'CASCADE',
    }))
    .sort((a, b) => a.column.localeCompare(b.column));

const declaredReferences = ({ references }: TableSpec): readonly ReferenceSpec[] =>
  [...references].sort((a, b) => a.column.localeCompare(b.column));

/** The value of a column a partial index is for, from the statement that made it. */
const whereOf = (db: LocalDb, index: string): IndexSpec['where'] => {
  const [, column = '', is = ''] = /WHERE (\w+) = '(\w+)'$/.exec(madeBy(db, index)) ?? [];
  return { column, is };
};

const replayedIndexes = (db: LocalDb, table: string) =>
  (db.all(`PRAGMA index_list(${table})`) as unknown as IndexList[])
    .filter((index) => index.origin === CREATED_INDEX)
    .map((index) => ({
      name: index.name,
      table,
      columns: (db.all(`PRAGMA index_info(${index.name})`) as unknown as IndexInfo[])
        .sort((a, b) => a.seqno - b.seqno)
        .flatMap(({ name }) => name ?? []),
      unique: index.unique === 1,
      ...(index.partial === 1 ? { where: whereOf(db, index.name) } : {}),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

const declaredIndexes = (table: string): IndexSpec[] =>
  LOCAL_INDEXES.filter((index) => index.table === table)
    .map((index) => ({ ...index, columns: [...index.columns] }))
    .sort((a, b) => a.name.localeCompare(b.name));

describe('local SQLite migrations', () => {
  it('let one workout run: its index holds the same value in every row that runs, and in no other', () => {
    const db = openNodeLocalDb();
    migrateLocalDb(db);
    expect(madeBy(db, 'workouts_active_idx')).toMatch(
      / ON workouts \(\(1\)\) WHERE state = 'running'$/,
    );
  });

  it('apply from scratch once; a second run only reads user_version', () => {
    const db = countingDb(openNodeLocalDb());
    expect(migrateLocalDb(db)).toBe(LOCAL_MIGRATIONS.length);
    db.reset();
    expect(migrateLocalDb(db)).toBe(LOCAL_MIGRATIONS.length);
    // No DDL, no write, no transaction: the one statement is the version read.
    expect(db.byOp()).toEqual({ pragma: 1 });
  });

  it('replayed, give exactly the declared tables, columns, checks, references and indexes', () => {
    const db = openNodeLocalDb();
    migrateLocalDb(db);
    const tables = db
      .all("select name from sqlite_master where type = 'table' order by name")
      .map((row) => row.name);
    expect(tables).toEqual(LOCAL_TABLES.map((table) => table.name).sort());
    for (const table of LOCAL_TABLES) {
      expect(replayedColumns(db, table.name), table.name).toEqual(
        table.columns.map(expectedColumn),
      );
      expect(replayedChecks(db, table.name), table.name).toEqual(declaredChecks(table));
      expect(replayedReferences(db, table.name), table.name).toEqual(declaredReferences(table));
      expect(madeBy(db, table.name).split('DEFERRABLE INITIALLY DEFERRED')).toHaveLength(
        table.references.length + 1,
      );
      expect(replayedIndexes(db, table.name), table.name).toEqual(declaredIndexes(table.name));
    }
  });
});
