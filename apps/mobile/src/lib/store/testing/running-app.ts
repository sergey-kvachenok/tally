import { COMMAND_KIND, type ImplementedKind } from '@tally/shared/commands';
import { EMPTY_SET_VALUES, newSet, weightIn } from '@tally/shared/exercise';
import { namedExerciseOf } from '@tally/shared/model';
import {
  DEADLIFT,
  makeCatalog,
  makeExerciseForm,
  SQUAT,
  TEST_DAY,
  TEST_ID,
  TEST_NOW,
  testUuid,
} from '@tally/shared/testing';

import { storeShippedCatalog } from '../../db/catalog-store';
import { createSqliteReadModel } from '../../db/sqlite-read-model';
import { createDispatchGroup } from '../dispatch-group';
import type { DispatchInput } from '../dispatch-types';
import { projectInto } from '../store-writes';
import { createHarness, openSettingsDb } from './harness';

// Tests only: the store over a database with a running workout, and the gestures that fill it.

export const EXERCISES = [testUuid(160), testUuid(161)] as const;
export const SLUGS = [SQUAT.slug, DEADLIFT.slug] as const;

/** An app with two own exercises, two of the catalog and a running workout. */
export const runningApp = (db = openSettingsDb()) => {
  storeShippedCatalog(db, makeCatalog(1, SQUAT, DEADLIFT));
  const h = createHarness(db);
  projectInto(h.store, createSqliteReadModel(db));
  const run = <K extends ImplementedKind>(kind: K, payload: DispatchInput<K>['payload']) => {
    const result = h.dispatch({ kind, payload });
    if (!result.ok) throw new Error(`not applied: ${JSON.stringify(result)}`);
    return result;
  };
  for (const [n, id] of EXERCISES.entries()) {
    const sets = [newSet(testUuid(170 + n))];
    run(COMMAND_KIND.CreateExercise, makeExerciseForm({ id, name: `Жим ${String(n)}`, sets }));
  }
  run(COMMAND_KIND.StartWorkout, { id: TEST_ID.Workout, startedAt: TEST_NOW, localDay: TEST_DAY });
  const filled = (n: number, sets: number) =>
    Array.from({ length: sets }, (_, at) => ({
      id: testUuid(n + 1 + at),
      ...EMPTY_SET_VALUES,
      ...weightIn(60, 'kg'),
      reps: 5,
    }));
  /** A card with its sets, the ids of all from `n`. */
  const add = (n: number, exercise: string, sets: number, workoutId: string = TEST_ID.Workout) => {
    const isOwn = !SLUGS.some((slug) => slug === exercise);
    run(COMMAND_KIND.AddWorkoutExercise, {
      id: testUuid(n),
      workoutId,
      ...namedExerciseOf(exercise, isOwn),
      sets: filled(n, sets),
    });
  };
  const group = createDispatchGroup({ ...h, report: () => undefined });
  /** An exercise created and added in one gesture, its ids from `n` too; whether it was. */
  const create = (n: number, sets: number, workoutId: string = TEST_ID.Workout): boolean => {
    const id = testUuid(n + 5_000_000);
    const inForm = filled(n + 5_000_000, sets).map((set) => ({ ...newSet(set.id), ...set }));
    const results = group(
      [
        { kind: COMMAND_KIND.CreateExercise, payload: makeExerciseForm({ id, sets: inForm }) },
        {
          kind: COMMAND_KIND.AddWorkoutExercise,
          payload: {
            id: testUuid(n),
            workoutId,
            ...namedExerciseOf(id, true),
            sets: filled(n, sets),
          },
        },
      ],
      { undoable: false },
    );
    return results.every(({ ok }) => ok);
  };
  return { ...h, run, add, create };
};
