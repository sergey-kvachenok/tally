import {
  CARDIO_FLAG,
  CATALOG_CHILDREN,
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogRows,
  catalogRowsOf,
  catalogSeedSchema,
  type CatalogTableName,
  columnNamesOf,
} from '@tally/shared/model';
import type { z } from 'zod';

import { SERVER_SCHEMA } from '../schema/server-schema';
import { sqlLiteral } from '../schema/sql-text';

// The one writer of the server's catalog tables: a script, one transaction, that makes them hold the
// content of the catalog's source (packages/shared/src/catalog/catalog.json). It compares the whole content, set based:
// an exercise whose own fields, names or synonyms differ is written and stamped with the version of
// the source, and nothing else is touched. It refuses what a phone would never learn of (a phone asks
// only for stamps above its own version): a source older than the newest version loaded, and other
// content under a version already loaded. It refuses too what would harm what the user recorded: a
// source without an exercise loaded before (a retired one stays in it, marked), and one that records
// something else than it did (packages/shared/src/catalog/README.md).
// scripts/load-catalog.mjs runs it through psql.

/** Why the script refuses, by the SQLSTATE it raises: the log of a deployment shows no more. */
export const CATALOG_LOAD_REFUSAL = {
  Older: { sqlState: 'TC001', reason: 'the database holds a newer catalogVersion' },
  NotRaised: { sqlState: 'TC002', reason: 'the content changed and catalogVersion did not' },
  Missing: { sqlState: 'TC003', reason: 'an exercise loaded before is not in the source' },
  Redefined: {
    sqlState: 'TC004',
    reason: 'an exercise loaded before has another type or other cardio fields',
  },
} as const;

const EXERCISE = columnNamesOf(CATALOG_TABLES[CATALOG_TABLE.Exercises].schema);
/** What a set of an exercise records. */
const RECORDED = [EXERCISE.type, ...Object.values(CARDIO_FLAG).map((flag) => EXERCISE[flag])];
const VERSIONS = `${SERVER_SCHEMA}.catalog_versions`;

type Table = {
  readonly name: CatalogTableName;
  readonly live: string;
  /** The temporary table of what the live one is to hold. */
  readonly next: string;
  readonly columns: readonly string[];
  /** The column that names the exercise. */
  readonly slug: string;
};
const tableOf = (name: CatalogTableName, slug: string): Table => ({
  name,
  live: `${SERVER_SCHEMA}.${name}`,
  next: `pg_temp.next_${name}`,
  columns: Object.values(columnNamesOf<z.ZodRawShape>(CATALOG_TABLES[name].schema)),
  slug,
});

const exercises = tableOf(CATALOG_TABLE.Exercises, EXERCISE.slug);
/** The names and the synonyms: written whenever their exercise is. */
const children = CATALOG_CHILDREN.map(({ table, slugColumn }) => tableOf(table, slugColumn));

const valueSql = (value: string | number | boolean | null): string =>
  typeof value === 'string' ? sqlLiteral(value) : String(value);

/** The temporary table of what `live` is to hold, with the rows of the source. */
const nextTableSql = ({ name, live, next, columns }: Table, source: CatalogRows): string => {
  const table = `create temp table ${next} (like ${live}) on commit drop;`;
  const fields = Object.keys(CATALOG_TABLES[name].schema.shape);
  const rows: readonly Readonly<Record<string, string | number | boolean | null>>[] = source[name];
  const values = rows.map(
    (row) => `(${fields.map((field) => valueSql(row[field] ?? null)).join(', ')})`,
  );
  return values.length === 0
    ? table
    : `${table}\ninsert into ${next} (${columns.join(', ')}) values\n${values.join(',\n')};`;
};

/** The exercises of the rows one side has and the other has not. */
const differenceSql = ({ live, next, columns, slug }: Table): string => {
  const content = columns.filter((c) => c !== EXERCISE.catalogVersion).join(', ');
  const minus = (a: string, b: string) =>
    `(select ${content} from ${a} except select ${content} from ${b})`;
  return `select ${slug} from (${minus(next, live)} union all ${minus(live, next)}) d`;
};

const CHANGED = 'pg_temp.changed_exercises';
const ofChanged = (slug: string): string => `${slug} in (select slug from ${CHANGED})`;

/** The changed exercises written with the new stamp, their names and synonyms replaced. */
const writeSql = (version: string): string => {
  const { live, next, columns, slug } = exercises;
  const stamped = columns.map((c) => (c === EXERCISE.catalogVersion ? version : c));
  const updates = columns.filter((c) => c !== slug).map((c) => `${c} = excluded.${c}`);
  return [
    `insert into ${live} (${columns.join(', ')})
select ${stamped.join(', ')} from ${next} where ${ofChanged(slug)}
on conflict (${slug}) do update set ${updates.join(', ')};`,
    ...children.flatMap((child) => [
      `delete from ${child.live} where ${ofChanged(child.slug)};`,
      `insert into ${child.live} (${child.columns.join(', ')})
select ${child.columns.join(', ')} from ${child.next} where ${ofChanged(child.slug)};`,
    ]),
  ].join('\n');
};

const recordedOf = (row: string): string => RECORDED.map((column) => `${row}.${column}`).join(', ');

/** Raises unless the source may be loaded over what the database holds. */
const guardSql = (version: string): string => `do $$
declare
  loaded integer := (select max(version) from ${VERSIONS});
begin
  if ${version} < loaded then
    raise exception using errcode = ${sqlLiteral(CATALOG_LOAD_REFUSAL.Older.sqlState)};
  end if;
  if exists (select ${exercises.slug} from ${exercises.live}
      except select ${exercises.slug} from ${exercises.next}) then
    raise exception using errcode = ${sqlLiteral(CATALOG_LOAD_REFUSAL.Missing.sqlState)};
  end if;
  if exists (select from ${exercises.live} l join ${exercises.next} n using (${exercises.slug})
      where (${recordedOf('l')}) is distinct from (${recordedOf('n')})) then
    raise exception using errcode = ${sqlLiteral(CATALOG_LOAD_REFUSAL.Redefined.sqlState)};
  end if;
  if ${version} = loaded and exists (select from ${CHANGED}) then
    raise exception using errcode = ${sqlLiteral(CATALOG_LOAD_REFUSAL.NotRaised.sqlState)};
  end if;
end;
$$;`;

/** The script of a source, which must be valid; its one answer is the version, the exercises not retired and the ones it wrote. */
export const catalogLoadSql = (source: unknown): string => {
  const seed = catalogSeedSchema.parse(source);
  const rows = catalogRowsOf(seed);
  const version = String(seed.catalogVersion);
  return [
    'begin;',
    // One loader at a time: a second one waits, then compares with what the first left.
    `lock table ${VERSIONS} in share row exclusive mode;`,
    ...[exercises, ...children].map((table) => nextTableSql(table, rows)),
    `create temp table ${CHANGED} on commit drop as
${[exercises, ...children].map(differenceSql).join('\nunion\n')};`,
    guardSql(version),
    `insert into ${VERSIONS} (version) values (${version}) on conflict do nothing;`,
    writeSql(version),
    `select max(version) as version,
  (select count(*) from ${exercises.live} where not ${EXERCISE.isRetired}) as exercises,
  (select count(*) from ${CHANGED}) as changed
from ${VERSIONS};`,
    'commit;',
  ].join('\n');
};
