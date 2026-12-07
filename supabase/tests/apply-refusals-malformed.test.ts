// Refusal parity for malformed commands and for a stranger addressing another account's
// rows: both sides refuse with the same code and nothing changes.
import { COMMAND_KIND, type CommandEnvelope } from '@tally/shared/commands';
import { makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import { logSetPayload, setRef, uiEventPayload } from './command-payloads';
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
const { Workout: W, Card: C, PendingSet: P, DoneSet: D } = BASE_ID;

/** Command numbers (and clientTs seconds) of the cases. */
const STEP_BASE = 700;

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

describe('refusal parity: malformed commands', () => {
  it.each(INVALID.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(base, base.a, make(STEP_BASE + i))).toEqual({
      memory: code,
      server: code,
    });
  });
});

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    await expectBaseUnchanged(base);
  });
});
