import { applyCommand } from '../commands/apply/apply-command';
import type { ApplyResult, Clock } from '../commands/apply/apply-result';
import type { ReadModel } from '../commands/apply/read-model';
import type { Command } from '../commands/command';
import { TABLE_NAME } from '../model/table-name';
import { TEST_ID } from './ids';
import { createMemoryStore, type MemorySeed, type MemoryStore } from './memory-store';

// An in-memory ReadModel that commits RowChange[] with the production LWW rule. Tests chain
// commands on it; the server convergence suite compares its domainState() with Postgres
// after the same commands.

export type MemoryModel = ReadModel &
  MemoryStore & {
    /** applyCommand, then commit when it applied. */
    execute(command: Command, clock: Clock): ApplyResult;
  };

/** catalogIds: the shared catalog exercises the model knows (hasCatalogExercise). */
export const createMemoryModel = (
  seed: MemorySeed = {},
  userId: string = TEST_ID.User,
  catalogIds: readonly string[] = [],
): MemoryModel => {
  const store = createMemoryStore(seed);
  const model: MemoryModel = {
    ...store,
    userId,
    getWorkout: (id) => store.one(TABLE_NAME.Workouts, id),
    getActiveWorkout: (owner) =>
      store
        .rows(TABLE_NAME.Workouts)
        .find((w) => w.userId === owner && w.finishedAt === null && w.deletedAt === null) ?? null,
    getWorkoutExercise: (id) => store.one(TABLE_NAME.WorkoutExercises, id),
    getExercisesOfWorkout: (workoutId) =>
      store
        .rows(TABLE_NAME.WorkoutExercises)
        .filter((card) => card.workoutId === workoutId)
        .sort((a, b) => a.position - b.position),
    getSet: (id) => store.one(TABLE_NAME.Sets, id),
    getSetsOfExercise: (cardId) =>
      store
        .rows(TABLE_NAME.Sets)
        .filter((set) => set.workoutExerciseId === cardId)
        .sort((a, b) => a.setNo - b.setNo),
    getSettings: (owner) => store.one(TABLE_NAME.UserSettings, owner),
    getExercise: (id) => store.one(TABLE_NAME.UserExercises, id),
    getExerciseByCatalogId: (catalogId) =>
      store
        .rows(TABLE_NAME.UserExercises)
        .find((e) => e.catalogId === catalogId && e.mergedInto === null) ?? null,
    hasCatalogExercise: (catalogId) => catalogIds.includes(catalogId),
    getNote: (id) => store.one(TABLE_NAME.Notes, id),
    getNotesOfWorkout: (workoutId) =>
      store
        .rows(TABLE_NAME.Notes)
        .filter((note) => note.workoutId === workoutId)
        .sort((a, b) => a.id.localeCompare(b.id)),
    getWorkoutDraft: (workoutId) => store.one(TABLE_NAME.WorkoutDrafts, workoutId),
    execute: (command, clock) => {
      const result = applyCommand(model, command, clock);
      if (result.ok) store.commit(result.changes);
      return result;
    },
  };
  return model;
};
