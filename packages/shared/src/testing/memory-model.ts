import { applyCommand } from '../commands/apply/apply-command';
import type { ApplyResult } from '../commands/apply/apply-result';
import type { ReadModel } from '../commands/apply/read-model';
import type { Command } from '../commands/command';
import { inPlaceOrder } from '../exercise/place-order';
import { catalogRowsOf } from '../model/catalog-rows';
import type { CatalogSeed } from '../model/catalog-seed';
import { exerciseKeyOf } from '../model/named-exercise';
import { TABLE_NAME } from '../model/row-change-tables';
import { CATALOG_TABLE } from '../model/table-shape/catalog-tables';
import { isFinished, isRunning } from '../model/workout';
import { createMemoryStore, type MemorySeed, type MemoryStore } from './memory-store';

// An in-memory ReadModel that commits RowWrite[] with the production rule. Tests chain
// commands on it and compare its domainState() before and after.

export type MemoryModel = ReadModel &
  MemoryStore & {
    /** applyCommand, then commit when it applied. */
    execute(command: Command): ApplyResult;
  };

export const createMemoryModel = (
  seed: MemorySeed = {},
  catalog: CatalogSeed | null = null,
): MemoryModel => {
  const store = createMemoryStore(seed);
  const rows = catalog === null ? [] : catalogRowsOf(catalog)[CATALOG_TABLE.Exercises];
  const model: MemoryModel = {
    ...store,
    getSettings: () => store.rows(TABLE_NAME.UserSettings)[0] ?? null,
    getExercise: (id) => store.one(TABLE_NAME.Exercises, id),
    getExerciseSets: (exerciseId) =>
      store
        .rows(TABLE_NAME.ExerciseSets)
        .filter((set) => set.exerciseId === exerciseId)
        .sort(inPlaceOrder),
    getCatalogEntry: (slug) => {
      const row = rows.find((entry) => entry.slug === slug);
      const names = catalog?.exercises.find((entry) => entry.slug === slug)?.names;
      return row === undefined || names === undefined ? null : { ...row, names };
    },
    getExerciseEdits: (exerciseSlug) =>
      store.rows(TABLE_NAME.ExerciseEdits).find((row) => row.exerciseSlug === exerciseSlug) ?? null,
    getExerciseEditSets: (editsId) =>
      store
        .rows(TABLE_NAME.ExerciseEditSets)
        .filter((set) => set.editsId === editsId)
        .sort(inPlaceOrder),
    getArchivedExercise: (key) =>
      store.rows(TABLE_NAME.ArchivedExercises).find((row) => exerciseKeyOf(row) === key) ?? null,
    getWorkout: (id) => store.one(TABLE_NAME.Workouts, id),
    getRunningWorkout: () => store.rows(TABLE_NAME.Workouts).find(isRunning) ?? null,
    countFinishedWorkouts: (key) => {
      const cards = store.rows(TABLE_NAME.WorkoutExercises);
      const has = new Set(
        cards.filter((card) => exerciseKeyOf(card) === key).map(({ workoutId }) => workoutId),
      );
      return store.rows(TABLE_NAME.Workouts).filter((one) => isFinished(one) && has.has(one.id))
        .length;
    },
    getWorkoutExercise: (id) => store.one(TABLE_NAME.WorkoutExercises, id),
    getWorkoutExercises: (workoutId) =>
      store
        .rows(TABLE_NAME.WorkoutExercises)
        .filter((card) => card.workoutId === workoutId)
        .sort(inPlaceOrder),
    getWorkoutSet: (id) => store.one(TABLE_NAME.WorkoutSets, id),
    getWorkoutSets: (cardIds) =>
      store
        .rows(TABLE_NAME.WorkoutSets)
        .filter((set) => cardIds.includes(set.workoutExerciseId))
        .sort(inPlaceOrder),
    execute: (command) => {
      const result = applyCommand(model, command);
      if (result.ok) store.commit(result.changes);
      return result;
    },
  };
  return model;
};
