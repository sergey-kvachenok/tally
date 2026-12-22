import {
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogRows,
  catalogRowsOf,
  catalogSeedSchema,
  type CatalogTableName,
  columnNamesOf,
  snakeOf,
} from '@tally/shared/model';
import type { z } from 'zod';

import type { LocalDb } from './local-db';
import { toSqlRow } from './row-mapper';
import { chunked, sqlList } from './sql-list';
import { upsertRows } from './upsert-rows';

// The phone's copy of the exercise catalog (decisions/offline.md, "The catalog on the phone"): the
// one the app ships with, then what the server changed since. System writers write it, never a
// command, and nothing in it is the user's.

const E = columnNamesOf(CATALOG_TABLES[CATALOG_TABLE.Exercises].schema);
const EXERCISES = CATALOG_TABLE.Exercises;
/** The names and the synonyms, each with the column that names the exercise. */
const CHILDREN = [
  {
    table: CATALOG_TABLE.Names,
    slug: columnNamesOf(CATALOG_TABLES[CATALOG_TABLE.Names].schema).exerciseSlug,
  },
  {
    table: CATALOG_TABLE.Synonyms,
    slug: columnNamesOf(CATALOG_TABLES[CATALOG_TABLE.Synonyms].schema).exerciseSlug,
  },
] as const;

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
    for (const { table, slug } of CHILDREN) {
      for (const piece of chunked(slugs)) {
        db.run(`DELETE FROM ${table} WHERE ${slug} IN (${sqlList(piece)})`, piece);
      }
      upsert(db, rows, table);
    }
  });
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
