import { applyCommand } from '../commands/apply/apply-command';
import type { ApplyResult, Clock } from '../commands/apply/apply-result';
import type { ReadModel } from '../commands/apply/read-model';
import type { Command } from '../commands/command';
import type { LocalizedNames } from '../i18n/localized-name';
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

/** Ties are broken by id in binary order, as SQLite and Postgres order uuids. */
const byId = (a: { readonly id: string }, b: { readonly id: string }): number =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/**
 * catalogIds: the shared catalog exercises the model knows (hasCatalogExercise); catalogNames:
 * their names per locale (getCatalogNames).
 */
export const createMemoryModel = (
  seed: MemorySeed = {},
  userId: string = TEST_ID.User,
  catalogIds: readonly string[] = [],
  catalogNames: Readonly<Record<string, LocalizedNames>> = {},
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
        .sort((a, b) => a.position - b.position || byId(a, b)),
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
        .filter((e) => e.catalogId === catalogId && e.mergedInto === null)
        .sort(byId)[0] ?? null,
    hasCatalogExercise: (catalogId) => catalogIds.includes(catalogId),
    getCatalogNames: (catalogId) => catalogNames[catalogId] ?? {},
    getNote: (id) => store.one(TABLE_NAME.Notes, id),
    getNotesOfWorkout: (workoutId) =>
      store
        .rows(TABLE_NAME.Notes)
        .filter((note) => note.workoutId === workoutId)
        .sort(byId),
    getWorkoutDraft: (workoutId) => store.one(TABLE_NAME.WorkoutDrafts, workoutId),
    execute: (command, clock) => {
      const result = applyCommand(model, command, clock);
      if (result.ok) store.commit(result.changes);
      return result;
    },
  };
  return model;
};
