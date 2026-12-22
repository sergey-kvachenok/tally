import {
  camelOf,
  CATALOG_CHILDREN,
  CATALOG_TABLE,
  CATALOG_TABLES,
  type CatalogChildName,
  catalogExerciseRowSchema,
  type CatalogRows,
  hasNoDuplicates,
  LOCALES,
  snakeOf,
} from '@tally/shared/model';
import { z } from 'zod';

import { storedCatalogVersion, writeCatalogRows } from '../db/catalog-store';
import type { LocalDb } from '../db/local-db';
import { classifyCall, type StopClass, SYNC_CLASS, SYNC_PHASE } from './outcome-class';
import { readRowsAbove, type ServerCallDeps } from './server-call';
import { countedRowsOf } from './server-rows';

// What the server changed in the catalog since the stored copy (decisions/offline.md, "The catalog on
// the phone"): the exercises stamped above its version, each with its names and synonyms, in one
// request, so the answer is of one moment. It is taken whole or not at all: an answer with fewer rows
// than the server counted, with a row this version of the app does not know, or with an exercise that
// is not whole, changes nothing. A column the app does not know is left out: the server may add one.

const { Exercises, Names } = CATALOG_TABLE;
const VERSION_FIELD = 'catalogVersion' satisfies keyof typeof catalogExerciseRowSchema.shape;
/** PostgREST's form of a row with the rows that refer to it. */
const WITH_CHILDREN = ['*', ...CATALOG_CHILDREN.map(({ table }) => `${table}(*)`)].join();

/** A row in columns, read as `schema`; a column the phone does not know is left out. */
const inColumns = <S extends z.ZodRawShape>(schema: z.ZodObject<S>) =>
  z
    .record(z.string(), z.unknown())
    .transform((row) =>
      Object.fromEntries(Object.entries(row).map(([column, value]) => [camelOf(column), value])),
    )
    .pipe(schema);

type ChildRows = Pick<CatalogRows, CatalogChildName>;
const exercisesSchema = z.array(inColumns(catalogExerciseRowSchema));
const childrenSchema = z.array(
  z.object(
    Object.fromEntries(
      CATALOG_CHILDREN.map(({ table }) => [
        table,
        z.array(inColumns<z.ZodRawShape>(CATALOG_TABLES[table].schema)),
      ]),
    ) as unknown as { readonly [T in CatalogChildName]: z.ZodType<ChildRows[T]> },
  ),
);

/**
 * The rows of an answer of whole exercises, or null: every row is one this app knows, no exercise
 * comes twice, what comes with an exercise names it, and it has one name in every language.
 */
const parsedRows = (answer: readonly unknown[]): CatalogRows | null => {
  const exercises = exercisesSchema.safeParse(answer);
  const children = childrenSchema.safeParse(answer);
  if (!exercises.success || !children.success) return null;
  const slugs = exercises.data.map((row) => row.slug);
  const areWhole = children.data.every((row, index) => {
    const locales = row[Names].map(({ locale }) => locale);
    return (
      CATALOG_CHILDREN.every(({ table, slugField }) =>
        row[table].every((child) => child[slugField] === slugs[index]),
      ) &&
      locales.length === LOCALES.length &&
      hasNoDuplicates(locales)
    );
  });
  if (!areWhole || !hasNoDuplicates(slugs)) return null;
  const childRows = Object.fromEntries(
    CATALOG_CHILDREN.map(({ table }) => [table, children.data.flatMap((row) => [...row[table]])]),
  ) as unknown as ChildRows;
  return { [Exercises]: exercises.data, ...childRows };
};

export type CatalogFetch =
  /** `isChanged`: the stored catalog is another one now. */
  | { readonly ok: true; readonly isChanged: boolean }
  | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

const unusable = (why: string): CatalogFetch => ({
  ok: false,
  cls: SYNC_CLASS.Malformed,
  detail: `${Exercises}: ${why}`,
});

/** Brings the stored catalog to the server's; it throws only what SQLite throws, nothing written. */
export const fetchCatalog = async (db: LocalDb, call: ServerCallDeps): Promise<CatalogFetch> => {
  const since = storedCatalogVersion(db);
  const read = await readRowsAbove(call, Exercises, WITH_CHILDREN, snakeOf(VERSION_FIELD), since);
  if (!read.ok) {
    return { ok: false, cls: classifyCall(SYNC_PHASE.Catalog, read, 0), detail: read.detail };
  }
  const answer = countedRowsOf(read.data);
  if (!answer.ok) return unusable(answer.why);
  if (answer.rows.length === 0) return { ok: true, isChanged: false };
  const rows = parsedRows(answer.rows);
  if (rows === null)
    return unusable('an exercise is not whole, or not one this version of the app knows');
  const isChanged = db.transaction(() => {
    // Another fetch finished first: this answer may be older than what it stored.
    if (storedCatalogVersion(db) !== since) return false;
    writeCatalogRows(db, rows);
    return true;
  });
  return { ok: true, isChanged };
};
