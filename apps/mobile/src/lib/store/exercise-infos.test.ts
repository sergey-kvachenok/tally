import {
  makeSet,
  makeUserExercise,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from '../db/sqlite-read-model';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { EMPTY_PROJECTION } from './app-state';
import { projectModel } from './project-model';

const [OLD_W, OLDER_W, OLD_CARD, OLDER_CARD] = [
  testUuid(11),
  testUuid(12),
  testUuid(31),
  testUuid(32),
];

/** A running workout with one card, and two finished workouts with the same exercise. */
const seeded = () => {
  const db = openMigratedNodeDb();
  const finished = (id: string, startedAt: string) =>
    makeWorkout({ id, startedAt, finishedAt: startedAt, finishKind: 'manual' });
  const doneSet = (id: number, card: string, setNo: number, weightKg: number) =>
    makeSet({
      id: testUuid(id),
      workoutExerciseId: card,
      setNo,
      weightKg,
      reps: 8,
      status: 'done',
    });
  writeRowChanges(
    db,
    seedChanges({
      user_exercises: [makeUserExercise({ name: 'Жим лёжа' })],
      workouts: [
        makeWorkout(),
        finished(OLD_W, testIsoAt(-3600)),
        finished(OLDER_W, testIsoAt(-7200)),
      ],
      workout_exercises: [
        makeWorkoutExercise(),
        makeWorkoutExercise({ id: OLD_CARD, workoutId: OLD_W }),
        makeWorkoutExercise({ id: OLDER_CARD, workoutId: OLDER_W }),
      ],
      sets: [
        doneSet(51, OLD_CARD, 2, 102.5),
        doneSet(52, OLD_CARD, 1, 100),
        makeSet({ id: testUuid(53), workoutExerciseId: OLD_CARD, setNo: 3 }),
        doneSet(54, OLDER_CARD, 1, 90),
      ],
    }),
  );
  return db;
};

describe("projection of the cards' exercises", () => {
  it("carries the library row, the name and the last finished workout's done sets", () => {
    const model = createSqliteReadModel(seeded(), TEST_ID.User);
    const info = projectModel(model, EMPTY_PROJECTION).exerciseInfo[TEST_ID.Exercise];
    expect(info?.name).toEqual({ names: {}, fallback: 'Жим лёжа' });
    expect(info?.exercise.id).toBe(TEST_ID.Exercise);
    expect(info?.previousSets.map((set) => [set.setNo, set.weightKg])).toEqual([
      [1, 100],
      [2, 102.5],
    ]);
  });

  it('keeps every unchanged object on a second projection', () => {
    const model = createSqliteReadModel(seeded(), TEST_ID.User);
    const first = projectModel(model, EMPTY_PROJECTION);
    const second = projectModel(model, first);
    expect(second.exerciseInfo).toBe(first.exerciseInfo);
    expect(second.notesById).toBe(first.notesById);
    expect(second.setsById).toBe(first.setsById);
    expect(second.cardIds).toBe(first.cardIds);
  });

  it('skips the workout it is asked from; no history is an empty list', () => {
    const model = createSqliteReadModel(seeded(), TEST_ID.User);
    const previous = model.getPreviousSetsOf(
      new Map([
        [TEST_ID.Exercise, [TEST_ID.Exercise]],
        [testUuid(99), [testUuid(99)]],
      ]),
      OLD_W,
    );
    expect(previous.get(TEST_ID.Exercise)?.map((set) => set.weightKg)).toEqual([90]);
    expect(previous.has(testUuid(99))).toBe(false);
  });
});
