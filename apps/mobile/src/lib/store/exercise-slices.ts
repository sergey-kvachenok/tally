import type { ReadModel, TableRow } from '@tally/shared/commands';
import { inSetOrder } from '@tally/shared/exercise';
import { type ExerciseSet, TABLE_NAME } from '@tally/shared/model';

import type { Projection } from './app-state';
import { patchRows, type RowsById } from './stable-rows';
import type { TouchedRow } from './touched-rows';

// The slices of the own exercises and their sets. The full projection and the point updates differ
// only in which rows they read again; what the slices make of them is written here once.

type ExerciseSlices = Pick<Projection, 'exercises' | 'exerciseSets' | 'exerciseSetIds'>;
type ExerciseTable = typeof TABLE_NAME.Exercises | typeof TABLE_NAME.ExerciseSets;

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

/** Per exercise the ids of its sets in their order; an unchanged list keeps its object. */
const setIdsOf = (
  sets: RowsById<ExerciseSet>,
  previous: Projection['exerciseSetIds'],
): Projection['exerciseSetIds'] => {
  const lists = new Map<string, string[]>();
  for (const { id, exerciseId } of Object.values(sets).sort(inSetOrder)) {
    const list = lists.get(exerciseId);
    if (list === undefined) lists.set(exerciseId, [id]);
    else list.push(id);
  }
  return Object.fromEntries(
    [...lists].map(([exerciseId, ids]) => {
      const known = previous[exerciseId];
      return [exerciseId, known?.join() === ids.join() ? known : ids];
    }),
  );
};

/** The slices after the `touched` rows were written; without them, of every row there is. */
export const exerciseSlices = (
  model: ReadModel,
  previous: ExerciseSlices,
  touched?: readonly TouchedRow[],
): ExerciseSlices => {
  const exerciseSets = readAgain(model, TABLE_NAME.ExerciseSets, previous.exerciseSets, touched);
  return {
    exercises: readAgain(model, TABLE_NAME.Exercises, previous.exercises, touched),
    exerciseSets,
    exerciseSetIds:
      exerciseSets === previous.exerciseSets
        ? previous.exerciseSetIds
        : setIdsOf(exerciseSets, previous.exerciseSetIds),
  };
};
