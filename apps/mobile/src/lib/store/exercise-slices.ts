import type { ReadModel, TableRow } from '@tally/shared/commands';
import { inSetOrder } from '@tally/shared/exercise';
import { TABLE_NAME, type TableName } from '@tally/shared/model';

import type { IdLists, Projection } from './app-state';
import { patchRows, type RowsById } from './stable-rows';
import type { TouchedRow } from './touched-rows';

// The slices of the groups, of the own exercises, of the edits of the catalog's, of the sets of both and
// of the archive. The full projection and the point updates differ only in which rows they read again; what the
// slices make of them is written here once.

type ExerciseSlices = Omit<Projection, 'settings'>;
type ExerciseTable = Exclude<TableName, typeof TABLE_NAME.UserSettings>;

/** `known` once the touched rows of the table, or all of them, were read again in one statement. */
const readAgain = <T extends ExerciseTable>(
  model: ReadModel,
  table: T,
  known: RowsById<TableRow[T]>,
  touched: readonly TouchedRow[] | undefined,
): RowsById<TableRow[T]> => {
  if (touched === undefined) {
    const rows = model.rows(table);
    return patchRows(known, [...Object.keys(known), ...rows.map(({ id }) => id)], rows);
  }
  const ids = touched.filter((row) => row.table === table).map(({ id }) => id);
  return ids.length === 0 ? known : patchRows(known, ids, model.rows(table, ids));
};

type AnySet = { readonly id: string; readonly position: number };
/** Sets by id, and per parent the ids of its sets. */
type SetSlices<S> = { readonly sets: RowsById<S>; readonly ids: IdLists };

/** `sets` with the ids of each parent's in their order; an unchanged list keeps its object. */
const withIds = <S extends AnySet>(
  sets: RowsById<S>,
  parentOf: (set: S) => string,
  previous: SetSlices<S>,
): SetSlices<S> => {
  if (sets === previous.sets) return previous;
  const lists = new Map<string, string[]>();
  for (const set of Object.values(sets).sort(inSetOrder)) {
    const list = lists.get(parentOf(set));
    if (list === undefined) lists.set(parentOf(set), [set.id]);
    else list.push(set.id);
  }
  const ids = [...lists].map(([parent, list]) => {
    const known = previous.ids[parent];
    return [parent, known?.join() === list.join() ? known : list] as const;
  });
  return { sets, ids: Object.fromEntries(ids) };
};

/** The slices after the `touched` rows were written; without them, of every row there is. */
export const exerciseSlices = (
  model: ReadModel,
  previous: ExerciseSlices,
  touched?: readonly TouchedRow[],
): ExerciseSlices => {
  const own = withIds(
    readAgain(model, TABLE_NAME.ExerciseSets, previous.exerciseSets, touched),
    ({ exerciseId }) => exerciseId,
    { sets: previous.exerciseSets, ids: previous.exerciseSetIds },
  );
  const edited = withIds(
    readAgain(model, TABLE_NAME.ExerciseEditSets, previous.exerciseEditSets, touched),
    ({ editsId }) => editsId,
    { sets: previous.exerciseEditSets, ids: previous.exerciseEditSetIds },
  );
  return {
    ownGroups: readAgain(model, TABLE_NAME.OwnGroups, previous.ownGroups, touched),
    groupPlaces: readAgain(model, TABLE_NAME.GroupPlaces, previous.groupPlaces, touched),
    archivedGroups: readAgain(model, TABLE_NAME.ArchivedGroups, previous.archivedGroups, touched),
    exercises: readAgain(model, TABLE_NAME.Exercises, previous.exercises, touched),
    exerciseSets: own.sets,
    exerciseSetIds: own.ids,
    exerciseEdits: readAgain(model, TABLE_NAME.ExerciseEdits, previous.exerciseEdits, touched),
    exerciseEditSets: edited.sets,
    exerciseEditSetIds: edited.ids,
    archivedExercises: readAgain(
      model,
      TABLE_NAME.ArchivedExercises,
      previous.archivedExercises,
      touched,
    ),
  };
};
