import {
  EQUIPMENT_NAME_MAX_LENGTH,
  EXERCISE_NAME_MAX_LENGTH,
  EXERCISE_NOTE_MAX_LENGTH,
  EXERCISE_SETS_MAX,
  exerciseSchema,
  exerciseSetSchema,
  REPS_MAX,
  REPS_MIN,
  REST_MIN_SEC,
  REST_NONE_SEC,
  SET_TIME_MAX_SEC,
  SET_TIME_MIN_SEC,
  TABLE_NAME,
  WEIGHT_STEP_MIN,
} from '@tally/shared/model';
import { makeExercise, makeExerciseSet, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb, tableOf } from './harness';

// The row-local domains of an own exercise and its sets refuse in Postgres exactly what the row
// schemas refuse: independent examples, run in both runtimes. A column holds the most of any unit;
// the bound of its own unit is the payload's. The rules between two fields run on
// the phone in the payload (packages/shared/src/commands/payloads), here in the table.

const CLOCKS = { clientTs: TEST_NOW, updatedAt: TEST_NOW };
const EMOJI = '💪';

describe('the tables of the own exercises', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await db.admin('insert into auth.users (id) values ($1)', [TEST_ID.User]);
  });
  afterAll(async () => db.close());

  it.each([
    ['name', 'я'.repeat(EXERCISE_NAME_MAX_LENGTH), true],
    ['name', 'я'.repeat(EXERCISE_NAME_MAX_LENGTH + 1), false],
    ['name', EMOJI.repeat(EXERCISE_NAME_MAX_LENGTH), true],
    ['name', '', false],
    ['name', ' \u00a0\n', false],
    ['type', 'time', true],
    ['type', 'cardio', true],
    ['type', 'swim', false],
    ['recordsTime', true, true],
    ['distanceUnit', 'mi', true],
    ['distanceUnit', 'm', false],
    ['distanceUnit', null, true],
    ['timerMode', 'until_stopped', true],
    ['timerMode', 'forever', false],
    ['muscleGroup', 'lats', true],
    ['muscleGroup', 'neck', false],
    ['muscleGroup', null, true],
    ['ownEquipment', 'С'.repeat(EQUIPMENT_NAME_MAX_LENGTH), true],
    ['ownEquipment', 'С'.repeat(EQUIPMENT_NAME_MAX_LENGTH + 1), false],
    ['restSec', REST_NONE_SEC, true],
    ['restSec', REST_MIN_SEC - 1, false],
    ['note', 'н'.repeat(EXERCISE_NOTE_MAX_LENGTH), true],
    ['note', 'н'.repeat(EXERCISE_NOTE_MAX_LENGTH + 1), false],
    ['note', '\u200b', true],
    ['workoutCount', -1, false],
  ] as const)('an exercise with %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseSchema.shape[field].safeParse(value).success).toBe(ok);
    const row = { ...makeExercise(), ...CLOCKS, [field]: value };
    expect(await db.accepts(tableOf(TABLE_NAME.Exercises), row)).toBe(ok);
  });

  it.each([
    ['weightStep', 2.5, true],
    ['weightStep', 0, false],
    ['ownWeightStep', WEIGHT_STEP_MIN, true],
    ['ownWeightStep', WEIGHT_STEP_MIN / 10, false],
    ['ownWeightStep', 110, true],
    ['ownWeightStep', 110.01, false],
  ] as const)('a step in a unit, %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseSchema.shape[field].safeParse(value).success).toBe(ok);
    const row = { ...makeExercise({ weightStepUnit: 'kg' }), ...CLOCKS, [field]: value };
    expect(await db.accepts(tableOf(TABLE_NAME.Exercises), row)).toBe(ok);
  });

  it.each([
    ['weight', 102.5, true],
    ['weight', -10, true],
    ['weight', 0.1 + 0.2, false],
    ['weight', 2205, true],
    ['weight', -660, true],
    ['weight', -660.01, false],
    ['weight', 2205.01, false],
    ['distance', 0, true],
    ['distance', 42.19, true],
    ['distance', 1000, true],
    ['distance', 1000.01, false],
    ['distance', -0.1, false],
    ['distance', 42.195, false],
    ['reps', REPS_MIN, true],
    ['reps', REPS_MIN - 1, false],
    ['reps', REPS_MAX + 1, false],
    ['timeSec', SET_TIME_MIN_SEC, true],
    ['timeSec', SET_TIME_MIN_SEC - 1, false],
    ['timeSec', SET_TIME_MAX_SEC + 1, false],
    ['position', EXERCISE_SETS_MAX - 1, true],
    ['position', EXERCISE_SETS_MAX, false],
  ] as const)('a set with %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseSetSchema.shape[field].safeParse(value).success).toBe(ok);
    await db.admin(`delete from ${tableOf(TABLE_NAME.Exercises)}`);
    await db.insert(tableOf(TABLE_NAME.Exercises), { ...makeExercise(), ...CLOCKS });
    const unit =
      field === 'weight'
        ? { weightUnit: 'kg' }
        : field === 'distance'
          ? { distanceUnit: 'km' }
          : {};
    const row = { ...makeExerciseSet(), ...unit, ...CLOCKS, [field]: value };
    expect(await db.accepts(tableOf(TABLE_NAME.ExerciseSets), row)).toBe(ok);
  });

  it.each([
    ['the own equipment is used and has no name', { usesOwnEquipment: true }],
    [
      'two pieces of equipment are chosen',
      { usesOwnEquipment: true, ownEquipment: 'Смит', equipment: 'barbell' },
    ],
    ['the own step is used and there is none', { usesOwnWeightStep: true, weightStepUnit: 'kg' }],
    ['a step belongs to no unit', { ownWeightStep: 7.5 }],
  ])('no exercise in which %s', async (_name, fields) => {
    const row = { ...makeExercise(), ...CLOCKS, ...fields };
    expect(await db.accepts(tableOf(TABLE_NAME.Exercises), row)).toBe(false);
  });

  it.each([
    ['a weight has no unit', { weight: 5 }],
    ['a unit has no weight', { weightUnit: 'kg' }],
    ['a distance has no unit', { distance: 5 }],
    ['a unit has no distance', { distanceUnit: 'km' }],
  ])('no set in which %s', async (_name, fields) => {
    const row = { ...makeExerciseSet(), ...CLOCKS, ...fields };
    expect(await db.accepts(tableOf(TABLE_NAME.ExerciseSets), row)).toBe(false);
  });
});
