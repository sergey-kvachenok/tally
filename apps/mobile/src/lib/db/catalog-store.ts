import {
  CATALOG_CHILDREN,
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogEntry,
  type CatalogRows,
  catalogRowsOf,
  catalogSeedSchema,
  type CatalogTableName,
  columnNamesOf,
  snakeOf,
} from '@tally/shared/model';
import type { z } from 'zod';

import { type Catalog, catalogOf, CATALOG_VIEW_SCHEMAS } from './catalog-view';
import type { LocalDb, SqlValue } from './local-db';
import { toSqlRow, withBooleans } from './row-mapper';
import { chunked, sqlList } from './sql-list';
import { upsertRows } from './upsert-rows';

// The phone's copy of the exercise catalog (decisions/offline.md, "The catalog on the phone"): the
// one the app ships with, then what the server changed since. System writers write it, never a
// command, and nothing in it is the user's.

const E = columnNamesOf(CATALOG_TABLES[CATALOG_TABLE.Exercises].schema);
const EXERCISES = CATALOG_TABLE.Exercises;

/**
 * The version of the stored copy, 0 without one: the newest stamp of its exercises, so it moves only
 * with the rows, in their transaction.
 */
export const storedCatalogVersion = (db: LocalDb): number =>
  Number(db.all(`SELECT max(${E.catalogVersion}) AS version FROM ${EXERCISES}`)[0]?.version ?? 0);

const upsert = (db: LocalDb, rows: CatalogRows, table: CatalogTableName): void => {
  const { schema, key } = CATALOG_TABLES[table];
  const columns = Object.values(columnNamesOf<z.ZodRawShape>(schema));
  upsertRows(db, table, key.map(snakeOf), columns, rows[table].map(toSqlRow));
};

/** Writes the exercises of `rows`; their names and synonyms take the place of the stored ones. */
export const writeCatalogRows = (db: LocalDb, rows: CatalogRows): void => {
  const slugs = rows[EXERCISES].map((row) => row.slug);
  db.transaction(() => {
    upsert(db, rows, EXERCISES);
    for (const { table, slugColumn } of CATALOG_CHILDREN) {
      for (const piece of chunked(slugs)) {
        db.run(`DELETE FROM ${table} WHERE ${slugColumn} IN (${sqlList(piece)})`, piece);
      }
      upsert(db, rows, table);
    }
  });
};

/** The rows of a catalog table as `CATALOG_VIEW_SCHEMAS` names their fields. */
const viewRows = <T extends CatalogTableName>(
  db: LocalDb,
  table: T,
  where = '',
  params: readonly SqlValue[] = [],
) => {
  const schema = CATALOG_VIEW_SCHEMAS[table];
  const columns = Object.entries(columnNamesOf<z.ZodRawShape>(schema))
    .map(([field, column]) => `${column} AS ${field}`)
    .join(', ');
  const rows = db.all(`SELECT ${columns} FROM ${table} ${where}`.trim(), params);
  return rows.map((row) => withBooleans(schema, row)) as unknown as readonly z.infer<
    (typeof CATALOG_VIEW_SCHEMAS)[T]
  >[];
};

/** The stored catalog without its retired exercises, whole: one statement per table. */
export const readCatalog = (db: LocalDb): Catalog =>
  catalogOf({
    [EXERCISES]: viewRows(db, EXERCISES, `WHERE ${E.isRetired} = 0`),
    [CATALOG_TABLE.Names]: viewRows(db, CATALOG_TABLE.Names),
    [CATALOG_TABLE.Synonyms]: viewRows(db, CATALOG_TABLE.Synonyms),
  });

/** One stored exercise as the catalog has it, a retired one too. */
export const readCatalogEntry = (db: LocalDb, slug: string): CatalogEntry | null => {
  const names = CATALOG_TABLE.Names;
  const { exerciseSlug } = columnNamesOf(CATALOG_TABLES[names].schema);
  const [entry] = catalogOf({
    [EXERCISES]: viewRows(db, EXERCISES, `WHERE ${E.slug} = ?`, [slug]),
    [names]: viewRows(db, names, `WHERE ${exerciseSlug} = ?`, [slug]),
    [CATALOG_TABLE.Synonyms]: [],
  });
  return entry ?? null;
};

/** The catalog as the app ships it: a catalogSeedSchema document, parsed only when it is stored. */
export type ShippedCatalog = { readonly catalogVersion: number };

/**
 * Stores the copy the app ships with when it is newer than the stored one, whole: an exercise it has
 * no more is retired. Otherwise it only reads the stored version.
 */
export const storeShippedCatalog = (db: LocalDb, shipped: ShippedCatalog): void => {
  if (shipped.catalogVersion <= storedCatalogVersion(db)) return;
  const rows = catalogRowsOf(catalogSeedSchema.parse(shipped));
  db.transaction(() => {
    writeCatalogRows(db, rows);
    // Every row of the copy carries its version, so an older stamp is an exercise it has not.
    db.run(`UPDATE ${EXERCISES} SET ${E.isRetired} = 1 WHERE ${E.catalogVersion} < ?`, [
      shipped.catalogVersion,
    ]);
  });
};
