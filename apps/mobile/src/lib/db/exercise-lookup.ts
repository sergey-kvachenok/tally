import { catalogName, type LocalizedName, type LocalizedNames, ownName } from '@tally/shared/i18n';
import { TABLE_NAME, type UserExercise } from '@tally/shared/model';

import type { LocalDb } from './local-db';
import type { ExerciseLookup } from './phone-read-model';
import { fromSqlRow } from './row-mapper';
import { sqlList } from './sql-list';

// Card exercises → live row, name, aliases: one statement for the rows and their aliases
// (a second one only when a card's exercise was merged), one for the catalog names.

const U = TABLE_NAME.UserExercises;

const exercisesWhere = (db: LocalDb, ids: readonly string[]): readonly UserExercise[] =>
  ids.length === 0
    ? []
    : db
        .all(
          `SELECT * FROM ${U} WHERE id IN (${sqlList(ids)}) OR merged_into IN (${sqlList(ids)})`,
          [...ids, ...ids],
        )
        .map((row) => fromSqlRow(U, row) as unknown as UserExercise);

const catalogNamesOf = (
  db: LocalDb,
  ids: readonly string[],
): ReadonlyMap<string, LocalizedNames> => {
  const names = new Map<string, Record<string, string>>();
  if (ids.length === 0) return names;
  const sql = `SELECT exercise_id, locale, name FROM catalog_exercise_names WHERE exercise_id IN (${sqlList(ids)})`;
  for (const row of db.all(sql, ids)) {
    const id = String(row.exercise_id);
    names.set(id, { ...names.get(id), [String(row.locale)]: String(row.name) });
  }
  return names;
};

const nameOf = (
  live: UserExercise,
  names: ReadonlyMap<string, LocalizedNames>,
): LocalizedName | null => {
  if (live.name !== null) return ownName(live.name);
  if (live.catalogId === null) return null;
  const name = catalogName(names.get(live.catalogId) ?? {});
  return name.fallback === '' ? null : name;
};

/** Where the lookup reads: rows by id or merged into those ids; catalog names by catalog id. */
export type ExerciseSource = {
  readonly exercisesWhere: (ids: readonly string[]) => readonly UserExercise[];
  readonly catalogNamesOf: (ids: readonly string[]) => ReadonlyMap<string, LocalizedNames>;
};

export const sqliteExerciseSource = (db: LocalDb): ExerciseSource => ({
  exercisesWhere: (ids) => exercisesWhere(db, ids),
  catalogNamesOf: (ids) => catalogNamesOf(db, ids),
});

export const exerciseLookupOf = (
  source: ExerciseSource,
  keys: readonly string[],
): ReadonlyMap<string, ExerciseLookup> => {
  const rows = new Map(source.exercisesWhere(keys).map((row) => [row.id, row]));
  const missingLives = [...new Set(keys.map((k) => rows.get(k)?.mergedInto ?? null))].filter(
    (id): id is string => id !== null && !rows.has(id),
  );
  for (const row of source.exercisesWhere(missingLives)) rows.set(row.id, row);
  const liveOf = (key: string) => {
    const row = rows.get(key);
    return row?.mergedInto != null ? (rows.get(row.mergedInto) ?? row) : row;
  };
  const lives = keys.map(liveOf).filter((row): row is UserExercise => row !== undefined);
  const catalogIds = lives.filter((l) => l.name === null && l.catalogId !== null);
  const names = source.catalogNamesOf([...new Set(catalogIds.map((l) => l.catalogId ?? ''))]);
  const lookup = new Map<string, ExerciseLookup>();
  for (const key of keys) {
    const live = liveOf(key);
    if (live === undefined) continue;
    const merged = [...rows.values()].filter((row) => row.mergedInto === live.id);
    const aliases = [live.id, ...merged.map((row) => row.id)].sort();
    lookup.set(key, { live, name: nameOf(live, names), aliases });
  }
  return lookup;
};
