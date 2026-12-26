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

/** The cards of an exercise in the workouts that are over. */
const pastCards = (store: MemoryStore, key: string) =>
  store.rows(TABLE_NAME.WorkoutExercises).flatMap((card) => {
    const workout = store.one(TABLE_NAME.Workouts, card.workoutId);
    const isPast = workout !== null && isFinished(workout) && exerciseKeyOf(card) === key;
    return isPast ? [{ workout, card }] : [];
  });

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
    countFinishedWorkouts: (key) =>
      new Set(pastCards(store, key).map(({ workout }) => workout.id)).size,
    getPastSets: (key) =>
      pastCards(store, key).flatMap(({ workout, card }) =>
        store
          .rows(TABLE_NAME.WorkoutSets)
          .filter((set) => set.workoutExerciseId === card.id)
          .map((set) => ({ workout, card, set })),
      ),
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
