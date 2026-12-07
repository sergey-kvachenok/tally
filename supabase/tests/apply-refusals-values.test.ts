// Refusal parity for values a column cannot hold (decimals, an own exercise's name over 60)
// and for a stranger addressing another account's rows: both sides refuse with the same code
// and nothing changes.
import { COMMAND_KIND } from '@tally/shared/commands';
import { OWN_EXERCISE_NAME_MAX_LENGTH } from '@tally/shared/model';
import { makeCommand, testIsoAt, testUuid, upsertExercisePayload } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import { addSetPayload, finishWorkoutPayload, logSetPayload, setRef } from './command-payloads';
import {
  BASE_ID,
  type Case,
  type RefusalBase,
  createRefusalBase,
  expectBaseUnchanged,
  runCase,
  withPayload,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const { Workout: W, FinishedWorkout: WF, PendingSet: P, DoneSet: D, Unknown: UNKNOWN } = BASE_ID;

/** Command numbers (and clientTs seconds) of each case table. */
const STEP_BASE = { Values: 750, Stranger: 800 } as const;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBase();
});
afterAll(() => base.db.close());

const edit = (n: number) => c(K.EditSet, { ...setRef(P), reps: 3 }, at(n));
const editWith = (patch: Record<string, number>) => (n: number) =>
  withPayload(edit(n), { ...setRef(P), ...patch });
/** Values a numeric(7, 2) / numeric(8, 1) set column would round or overflow. */
const VALUES: Case[] = [
  ['EditSet weight 0.001 kg', editWith({ weightKg: 60.123 }), 'invalid_payload'],
  ['EditSet weight over 99999.99', editWith({ weightKg: 100_000 }), 'invalid_payload'],
  ['EditSet weight under -99999.99', editWith({ weightKg: -100_000 }), 'invalid_payload'],
  ['EditSet input value 0.001', editWith({ inputValue: 12.345 }), 'invalid_payload'],
  ['EditSet input value over 99999.99', editWith({ inputValue: 100_000 }), 'invalid_payload'],
  ['EditSet distance 0.01 m', editWith({ distanceM: 12.34 }), 'invalid_payload'],
  ['EditSet distance over 9999999.9', editWith({ distanceM: 10_000_000 }), 'invalid_payload'],
  [
    'UpsertExercise with an own name over 60 characters',
    (n) => {
      const payload = upsertExercisePayload(testUuid(62));
      const long = { ...payload, name: 'я'.repeat(OWN_EXERCISE_NAME_MAX_LENGTH + 1) };
      return withPayload(c(K.UpsertExercise, payload, at(n)), long);
    },
    'invalid_payload',
  ],
];

const STRANGER: Case[] = [
  [
    "LogSet of another account's set",
    (n) => c(K.LogSet, logSetPayload(P, testIsoAt(n)), at(n)),
    'set_not_found',
  ],
  ["DeleteSet of another account's set", (n) => c(K.DeleteSet, setRef(D), at(n)), 'set_not_found'],
  [
    "AddSet on another account's card",
    (n) => c(K.AddSet, addSetPayload(UNKNOWN, 9), at(n)),
    'workout_exercise_not_found',
  ],
  [
    "FinishWorkout of another account's workout",
    (n) => c(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(n)), at(n)),
    'workout_not_found',
  ],
  [
    "ReopenWorkout of another account's workout",
    (n) => c(K.ReopenWorkout, { workoutId: WF }, at(n)),
    'workout_not_found',
  ],
];

describe('refusal parity: values a column cannot hold', () => {
  it.each(VALUES.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(base, base.a, make(STEP_BASE.Values + i))).toEqual({
      memory: code,
      server: code,
    });
  });
});

describe('refusal parity: a stranger addresses rows of another account', () => {
  it.each(STRANGER.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    const command = { ...make(STEP_BASE.Stranger + i), deviceId: BASE_ID.DeviceB };
    expect(await runCase(base, base.b, command)).toEqual({ memory: code, server: code });
  });
});

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
