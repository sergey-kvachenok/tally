import { applyCommand } from '../commands/apply/apply-command';
import type { ApplyResult, Clock } from '../commands/apply/apply-result';
import type { ReadModel } from '../commands/apply/read-model';
import type { Command } from '../commands/command';
import { inSetOrder } from '../exercise/set-order';
import { TABLE_NAME } from '../model/row-change-tables';
import { TEST_ID } from './ids';
import { createMemoryStore, type MemorySeed, type MemoryStore } from './memory-store';

// An in-memory ReadModel that commits RowWrite[] with the production LWW rule. Tests chain
// commands on it and compare its domainState() before and after.

export type MemoryModel = ReadModel &
  MemoryStore & {
    /** applyCommand, then commit when it applied. */
    execute(command: Command, clock: Clock): ApplyResult;
  };

export const createMemoryModel = (
  seed: MemorySeed = {},
  userId: string = TEST_ID.User,
): MemoryModel => {
  const store = createMemoryStore(seed);
  const model: MemoryModel = {
    ...store,
    userId,
    getSettings: (owner) => store.one(TABLE_NAME.UserSettings, owner),
    getExercise: (id) => store.one(TABLE_NAME.Exercises, id),
    getExerciseSets: (exerciseId) =>
      store
        .rows(TABLE_NAME.ExerciseSets)
        .filter((set) => set.exerciseId === exerciseId)
        .sort(inSetOrder),
    execute: (command, clock) => {
      const result = applyCommand(model, command, clock);
      if (result.ok) store.commit(result.changes);
      return result;
    },
  };
  return model;
};
