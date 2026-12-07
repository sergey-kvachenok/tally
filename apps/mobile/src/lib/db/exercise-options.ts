import { catalogName, type LocalizedNames, ownName } from '@tally/shared/i18n';
import type { Equipment, ExerciseType } from '@tally/shared/model';

import type { ExerciseOption } from '../library/exercise-option';
import { selectLiveExercises } from './live-exercises';
import type { LocalDb, SqlRow } from './local-db';

// The search sheet's list: live library rows (merged, archived, hidden left out) and the
// catalog exercises (not retired) the account has no live row for yet; names and synonyms in
// every locale. Read when the sheet opens, never per keystroke.

const groupBy = (rows: readonly SqlRow[], value: string): Map<string, Record<string, string[]>> => {
  const map = new Map<string, Record<string, string[]>>();
  for (const row of rows) {
    const id = String(row.exercise_id);
    const byLocale = map.get(id) ?? {};
    (byLocale[String(row.locale)] ??= []).push(String(row[value]));
    map.set(id, byLocale);
  }
  return map;
};

const namesOf = (byLocale: Record<string, string[]> | undefined): LocalizedNames =>
  Object.fromEntries(Object.entries(byLocale ?? {}).map(([locale, [name]]) => [locale, name]));

export const selectExerciseOptions = (db: LocalDb, userId: string): readonly ExerciseOption[] => {
  const names = groupBy(
    db.all('SELECT exercise_id, locale, name FROM catalog_exercise_names'),
    'name',
  );
  const synonyms = groupBy(
    db.all('SELECT exercise_id, locale, synonym FROM catalog_exercise_synonyms'),
    'synonym',
  );
  const synonymsOf = (catalogId: string | null): readonly string[] =>
    catalogId === null ? [] : Object.values(synonyms.get(catalogId) ?? {}).flat();
  const live = selectLiveExercises(db, userId);
  const own: ExerciseOption[] = live.map((row) => ({
    key: row.id,
    exerciseId: row.id,
    catalogId: row.catalogId,
    name:
      row.name !== null ? ownName(row.name) : catalogName(namesOf(names.get(row.catalogId ?? ''))),
    synonyms: synonymsOf(row.catalogId),
    type: row.type,
    equipment: row.equipment,
    stepKg: row.stepKg,
    stepLb: row.stepLb,
  }));
  const touched = new Set(live.map((row) => row.catalogId));
  const catalog = db
    .all('SELECT * FROM catalog_exercises WHERE retired_at IS NULL ORDER BY slug')
    .filter((row) => !touched.has(String(row.id)))
    .map((row): ExerciseOption => ({
      key: String(row.id),
      exerciseId: null,
      catalogId: String(row.id),
      name: catalogName(namesOf(names.get(String(row.id)))),
      synonyms: synonymsOf(String(row.id)),
      type: row.type as ExerciseType,
      equipment: row.equipment as Equipment,
      stepKg: Number(row.default_step_kg),
      stepLb: Number(row.default_step_lb),
    }));
  return [...own, ...catalog];
};
