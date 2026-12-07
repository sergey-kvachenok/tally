// Refusal parity for malformed commands and for a stranger addressing another account's
// rows: both sides refuse with the same code and nothing changes.
import { COMMAND_KIND, type CommandEnvelope } from '@tally/shared/commands';
import { makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  setRef,
  uiEventPayload,
} from './command-payloads';
import {
  BASE_ID,
  type Case,
  PENDING_STATE,
  type RefusalBase,
  createRefusalBase,
  expectBaseUnchanged,
  runCase,
  withPayload,
} from './refusal-base';

const K = COMMAND_KIND;
const c = makeCommand;
const {
  Workout: W,
  FinishedWorkout: WF,
  Card: C,
  PendingSet: P,
  DoneSet: D,
  Unknown: UNKNOWN,
} = BASE_ID;

/** Command numbers (and clientTs seconds) of each case table. */
const STEP_BASE = { Malformed: 700, Stranger: 800 } as const;

let base: RefusalBase;
beforeAll(async () => {
  base = await createRefusalBase();
});
afterAll(() => base.db.close());

const edit = (n: number) => c(K.EditSet, { ...setRef(P), reps: 3 }, at(n));
const skip = (n: number) =>
  c(K.SkipExercise, { workoutExerciseId: C, skippedAt: testIsoAt(n) }, at(n));
const INVALID: Case[] = [
  [
    'SkipExercise with a reason (removed: a skip has none)',
    (n) => withPayload(skip(n), { workoutExerciseId: C, reason: 'busy', skippedAt: testIsoAt(n) }),
    'invalid_payload',
  ],
  ['EditSet with an empty patch', (n) => withPayload(edit(n), setRef(P)), 'invalid_payload'],
  [
    'EditSet of a field it may not change (rpe)',
    (n) => withPayload(edit(n), { ...setRef(P), rpe: 8 }),
    'invalid_payload',
  ],
  [
    'EditSet with negative reps',
    (n) => withPayload(edit(n), { ...setRef(P), reps: -1 }),
    'invalid_payload',
  ],
  [
    'EditSet with a malformed set id',
    (n) => withPayload(edit(n), { setId: 'nope', workoutExerciseId: C, reps: 3 }),
    'invalid_payload',
  ],
  [
    'LogSet without reps',
    (n) => {
      const full = logSetPayload(P, testIsoAt(n));
      const withoutReps = Object.fromEntries(
        Object.entries(full).filter(([key]) => key !== 'reps'),
      );
      return withPayload(c(K.LogSet, full, at(n)), withoutReps);
    },
    'invalid_payload',
  ],
  [
    'LogSet with an RPE off the 0.5 grid',
    (n) =>
      withPayload(c(K.LogSet, logSetPayload(P, testIsoAt(n)), at(n)), {
        ...logSetPayload(P, testIsoAt(n)),
        rpe: 7.25,
      }),
    'invalid_payload',
  ],
  [
    'DeleteSet with an unknown key',
    (n) => withPayload(c(K.DeleteSet, setRef(P), at(n)), { ...setRef(P), force: true }),
    'invalid_payload',
  ],
  [
    'UnlogSet back to done',
    (n) =>
      c(
        K.UnlogSet,
        { ...setRef(D), restore: { ...PENDING_STATE, status: 'done' } } as never,
        at(n),
      ),
    'invalid_payload',
  ],
  [
    'UpdateSettings with an unknown theme',
    (n) => withPayload(c(K.UpdateSettings, { soundEnabled: false }, at(n)), { theme: 'neon' }),
    'invalid_payload',
  ],
  [
    'UpdateSettings with zero rest',
    (n) => withPayload(c(K.UpdateSettings, { soundEnabled: false }, at(n)), { defaultRestSec: 0 }),
    'invalid_payload',
  ],
  [
    'UpdateSettings with an unknown key',
    (n) => withPayload(c(K.UpdateSettings, { soundEnabled: false }, at(n)), { volume: 3 }),
    'invalid_payload',
  ],
  [
    'LogUiEvent with an empty screen',
    (n) =>
      withPayload(c(K.LogUiEvent, uiEventPayload(testUuid(61), n), at(n)), {
        ...uiEventPayload(testUuid(61), n),
        screen: '',
      }),
    'invalid_payload',
  ],
  [
    'an unknown key in the envelope',
    (n) => ({ ...edit(n), extra: 1 }) as unknown as CommandEnvelope,
    'invalid_payload',
  ],
  [
    'a vocabulary kind without an applier yet',
    (n) => ({ ...withPayload(edit(n), { workoutId: W }), kind: K.PauseWorkout }),
    'kind_not_implemented',
  ],
];

const editWith = (patch: Record<string, number>) => (n: number) =>
  withPayload(edit(n), { ...setRef(P), ...patch });
/** Values a numeric(7, 2) / numeric(8, 1) set column would round or overflow. */
const DECIMAL: Case[] = [
  ['EditSet weight 0.001 kg', editWith({ weightKg: 60.123 }), 'invalid_payload'],
  ['EditSet weight over 99999.99', editWith({ weightKg: 100_000 }), 'invalid_payload'],
  ['EditSet weight under -99999.99', editWith({ weightKg: -100_000 }), 'invalid_payload'],
  ['EditSet input value 0.001', editWith({ inputValue: 12.345 }), 'invalid_payload'],
  ['EditSet input value over 99999.99', editWith({ inputValue: 100_000 }), 'invalid_payload'],
  ['EditSet distance 0.01 m', editWith({ distanceM: 12.34 }), 'invalid_payload'],
  ['EditSet distance over 9999999.9', editWith({ distanceM: 10_000_000 }), 'invalid_payload'],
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

describe('refusal parity: malformed commands', () => {
  it.each([...INVALID, ...DECIMAL].map((row, i) => [...row, i] as const))(
    '%s → %s',
    async (_, make, code, i) => {
      expect(await runCase(base, base.a, make(STEP_BASE.Malformed + i))).toEqual({
        memory: code,
        server: code,
      });
    },
  );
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
