import { WEIGHT_UNIT } from '@tally/shared/model';
import {
  createMemoryModel,
  makeNote,
  makeSet,
  makeSettings,
  makeUserExercise,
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
    user_exercises: [
      makeUserExercise(),
      makeUserExercise({ id: testUuid(31), catalogId: testUuid(90) }),
    ],
    notes: [makeNote({ id: testUuid(72), workoutExerciseId: TEST_ID.Card }), makeNote()],
    workout_drafts: [
      {
        id: TEST_ID.Workout,
        userId: TEST_ID.User,
        workoutExerciseId: TEST_ID.Card,
        setId: TEST_ID.Set,
        weightKg: 102.5,
        reps: null,
        seconds: null,
        distanceM: null,
        rpe: 8,
        inputUnit: WEIGHT_UNIT.Lb,
        inputValue: 226,
        createdAt: testIsoAt(0),
        updatedAt: testIsoAt(0),
        clientTs: testIsoAt(0),
      },
    ],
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

  it('answers the library, note and draft lookups like the in-memory model', () => {
    const { model, memory } = seeded();
    expect(model.getExercise(TEST_ID.Exercise)).toEqual(memory.getExercise(TEST_ID.Exercise));
    expect(model.getExercise(TEST_ID.Exercise)?.perSide).toBe(false);
    expect(model.getExerciseByCatalogId(testUuid(90))).toEqual(
      memory.getExerciseByCatalogId(testUuid(90)),
    );
    expect(model.getNote(TEST_ID.Note)).toEqual(memory.getNote(TEST_ID.Note));
    expect(model.getNotesOfWorkout(TEST_ID.Workout)).toEqual(
      memory.getNotesOfWorkout(TEST_ID.Workout),
    );
    expect(model.getWorkoutDraft(TEST_ID.Workout)).toEqual(memory.getWorkoutDraft(TEST_ID.Workout));
    expect(model.getWorkoutDraft(testUuid(11))).toBeNull();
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

  it('names a catalog exercise per locale from the catalog mirror', () => {
    const db = openMigratedNodeDb();
    const catalogId = testUuid(70);
    db.run(
      `INSERT INTO catalog_exercises (id, slug, type, equipment, default_step_kg, default_step_lb,
       catalog_version) VALUES (?, 'squat', 'weight_reps', 'barbell', 2.5, 5, 1)`,
      [catalogId],
    );
    for (const [locale, name] of [
      ['ru', 'Присед'],
      ['en', 'Squat'],
    ] as const) {
      db.run('INSERT INTO catalog_exercise_names (exercise_id, locale, name) VALUES (?, ?, ?)', [
        catalogId,
        locale,
        name,
      ]);
    }
    const model = createSqliteReadModel(db, TEST_ID.User);
    expect(model.getCatalogNames(catalogId)).toEqual({ ru: 'Присед', en: 'Squat' });
    expect(model.getCatalogNames(testUuid(71))).toEqual({});
  });
});
