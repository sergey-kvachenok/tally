import {
  createMemoryModel,
  makeSet,
  makeSettings,
  makeWorkout,
  makeWorkoutExercise,
  TEST_ID,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { createSqliteReadModel } from './sqlite-read-model';
import { openMigratedNodeDb } from './testing/node-local-db';
import { writeRowChanges } from './write-row-changes';
import { seedChanges } from './testing/seed';

const seeded = () => {
  const db = openMigratedNodeDb();
  const rows = {
    workouts: [makeWorkout(), makeWorkout({ id: testUuid(11), finishedAt: testIsoAt(-60) })],
    workout_exercises: [
      makeWorkoutExercise({ id: testUuid(21), position: 1 }),
      makeWorkoutExercise(),
    ],
    sets: [makeSet({ id: testUuid(41), setNo: 2 }), makeSet()],
    user_settings: [makeSettings()],
  };
  writeRowChanges(db, seedChanges(rows));
  return { db, memory: createMemoryModel(rows), model: createSqliteReadModel(db, TEST_ID.User) };
};

describe('createSqliteReadModel', () => {
  it('answers every lookup like the in-memory model', () => {
    const { model, memory } = seeded();
    expect(model.getWorkout(TEST_ID.Workout)).toEqual(memory.getWorkout(TEST_ID.Workout));
    expect(model.getActiveWorkout(TEST_ID.User)).toEqual(memory.getActiveWorkout(TEST_ID.User));
    expect(model.getWorkoutExercise(TEST_ID.Card)).toEqual(memory.getWorkoutExercise(TEST_ID.Card));
    expect(model.getExercisesOfWorkout(TEST_ID.Workout)).toEqual(
      memory.getExercisesOfWorkout(TEST_ID.Workout),
    );
    expect(model.getSet(TEST_ID.Set)).toEqual(memory.getSet(TEST_ID.Set));
    expect(model.getSetsOfExercise(TEST_ID.Card)).toEqual(memory.getSetsOfExercise(TEST_ID.Card));
  });

  it('orders cards by position and sets by number', () => {
    const { model } = seeded();
    expect(model.getExercisesOfWorkout(TEST_ID.Workout).map((c) => c.position)).toEqual([0, 1]);
    expect(model.getSetsOfExercise(TEST_ID.Card).map((s) => s.setNo)).toEqual([1, 2]);
  });

  it('restores settings booleans and answers null for missing rows', () => {
    const { model } = seeded();
    expect(model.getSettings(TEST_ID.User)?.progressionEnabled).toBe(true);
    expect(model.getSettings(TEST_ID.OtherUser)).toBeNull();
    expect(model.getSet(testUuid(999))).toBeNull();
    expect(model.getActiveWorkout(TEST_ID.OtherUser)).toBeNull();
  });
});
