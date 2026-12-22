import {
  camelOf,
  CATALOG_TABLE,
  catalogExerciseRowSchema,
  catalogNameRowSchema,
  type CatalogRows,
  catalogSynonymRowSchema,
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
// than the server counted, or with a row this version of the app does not know, changes nothing.

const { Exercises, Names, Synonyms } = CATALOG_TABLE;
const VERSION_FIELD = 'catalogVersion' satisfies keyof typeof catalogExerciseRowSchema.shape;
/** PostgREST's form of a row with the rows that refer to it. */
const WITH_CHILDREN = `*,${Names}(*),${Synonyms}(*)`;

/** A row in columns, read as `schema`; a column the phone does not know is left out. */
const inColumns = <S extends z.ZodRawShape>(schema: z.ZodObject<S>) =>
  z
    .record(z.string(), z.unknown())
    .transform((row) =>
      Object.fromEntries(Object.entries(row).map(([column, value]) => [camelOf(column), value])),
    )
    .pipe(schema);

const exercisesSchema = z.array(inColumns(catalogExerciseRowSchema));
const childrenSchema = z.array(
  z.object({
    // One name per language, or the exercise is not whole.
    [Names]: z.array(inColumns(catalogNameRowSchema)).length(LOCALES.length),
    [Synonyms]: z.array(inColumns(catalogSynonymRowSchema)),
  }),
);

const parsedRows = (rows: readonly unknown[]): CatalogRows | null => {
  const exercises = exercisesSchema.safeParse(rows);
  const children = childrenSchema.safeParse(rows);
  if (!exercises.success || !children.success) return null;
  return {
    [Exercises]: exercises.data,
    [Names]: children.data.flatMap((row) => row[Names]),
    [Synonyms]: children.data.flatMap((row) => row[Synonyms]),
  };
};

export type CatalogFetch =
  { readonly ok: true } | { readonly ok: false; readonly cls: StopClass; readonly detail: string };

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
  if (answer.rows.length === 0) return { ok: true };
  const rows = parsedRows(answer.rows);
  if (rows === null) return unusable('a row is not one this version of the app knows');
  db.transaction(() => {
    // Another fetch finished first: this answer may be older than what it stored.
    if (storedCatalogVersion(db) === since) writeCatalogRows(db, rows);
  });
  return { ok: true };
};
