import { exerciseSchema, exerciseSetSchema, TABLE_NAME } from '@tally/shared/model';
import { makeExercise, makeExerciseSet, TEST_ID, TEST_NOW } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb, tableOf } from './harness';

// The row-local domains of an own exercise and its sets refuse in Postgres exactly what the row
// schemas refuse: independent examples, run in both runtimes. The rules between two fields run on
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
    ['name', 'я'.repeat(60), true],
    ['name', 'я'.repeat(61), false],
    ['name', EMOJI.repeat(60), true],
    ['name', '', false],
    ['name', ' \u00a0\n', false],
    ['type', 'time', true],
    ['type', 'cardio', false],
    ['muscleGroup', 'lats', true],
    ['muscleGroup', 'neck', false],
    ['muscleGroup', null, true],
    ['ownEquipment', 'С'.repeat(24), true],
    ['ownEquipment', 'С'.repeat(25), false],
    ['restSec', 0, true],
    ['restSec', 4, false],
    ['note', 'н'.repeat(2_000), true],
    ['note', 'н'.repeat(2_001), false],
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
    ['ownWeightStep', 0.01, true],
    ['ownWeightStep', 0.001, false],
    ['ownWeightStep', 9_999.99, true],
    ['ownWeightStep', 10_000, false],
  ] as const)('a step in a unit, %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseSchema.shape[field].safeParse(value).success).toBe(ok);
    const row = { ...makeExercise({ weightStepUnit: 'kg' }), ...CLOCKS, [field]: value };
    expect(await db.accepts(tableOf(TABLE_NAME.Exercises), row)).toBe(ok);
  });

  it.each([
    ['weight', 102.5, true],
    ['weight', -10, true],
    ['weight', 0.1 + 0.2, false],
    ['weight', 10_000, false],
    ['reps', 1, true],
    ['reps', 0, false],
    ['timeSec', 5, true],
    ['timeSec', 4, false],
    ['timeSec', 86_401, false],
    ['position', 49, true],
    ['position', 50, false],
  ] as const)('a set with %s = %s: accepted %s by both', async (field, value, ok) => {
    expect(exerciseSetSchema.shape[field].safeParse(value).success).toBe(ok);
    await db.admin(`delete from ${tableOf(TABLE_NAME.Exercises)}`);
    await db.insert(tableOf(TABLE_NAME.Exercises), { ...makeExercise(), ...CLOCKS });
    const unit = field === 'weight' ? { weightUnit: 'kg' } : {};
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
});
