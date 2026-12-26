import type { ReadModel, TableRow } from '@tally/shared/commands';
import type { TableName } from '@tally/shared/model';

// A read model that reads each row, and each table that is read whole, once while one command is
// described and applied (both read the rows the command is about). Made per command and dropped before the store reads
// what the command wrote, so it never serves a stale row.

const CACHED = [
  'getSettings',
  'getExercise',
  'getExerciseSets',
  'getCatalogEntry',
  'getExerciseEdits',
  'getExerciseEditSets',
  'getArchivedExercise',
  'getWorkout',
  'getRunningWorkout',
  'countFinishedWorkouts',
  'getPastSets',
  'getWorkoutExercise',
  'getWorkoutExercises',
  'getWorkoutSet',
  'getWorkoutSets',
] as const satisfies readonly (keyof ReadModel)[];

/** A reader by one id, or by a list of them. */
type Reader = (id: string | readonly string[]) => unknown;

export const readThrough = (model: ReadModel): ReadModel => {
  const cache = new Map<string, unknown>();
  const once = <T>(slot: string, read: () => T): T => {
    if (!cache.has(slot)) cache.set(slot, read());
    return cache.get(slot) as T;
  };
  const cached: Record<string, Reader> = {};
  for (const key of CACHED) {
    const read = (model[key] as Reader).bind(model);
    cached[key] = (id) => once(`${key}:${String(id)}`, () => read(id));
  }
  const rows = <T extends TableName>(table: T, ids?: readonly string[]): readonly TableRow[T][] =>
    ids === undefined ? once(`rows:${table}`, () => model.rows(table)) : model.rows(table, ids);
  return { ...model, ...cached, rows };
};
