// Refusal parity: every SQL apply_<kind> refuses exactly where the shared applier refuses,
// with the same code, and a refused command changes nothing on either side.
import {
  COMMAND_KIND,
  type Command,
  type CommandEnvelope,
  type RefusalReason,
} from '@tally/shared/commands';
import {
  type MemoryModel,
  TEST_ID,
  makeCommand,
  makeWorkoutExercise,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, at, runBoth, seedCard, serverRefusal } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  setRef,
  startWorkoutPayload,
  uiEventPayload,
} from './command-payloads';
import { normalizeDomainState, serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const W = TEST_ID.Workout;
const WF = testUuid(12);
const C = TEST_ID.Card;
const CF = testUuid(21);
const [P, D, SF] = [testUuid(44), testUuid(45), testUuid(46)];
const UNKNOWN = testUuid(99);
const USER_B = TEST_ID.OtherUser;

let db: SchemaDb;
let a: MemoryModel;
let b: MemoryModel;

/** Base: a finished workout (card CF, set SF) and a running one (card C, pending P, done D). */
const buildBase = async (): Promise<void> => {
  const run = async (command: Command) => {
    const { memory, server } = await runBoth(db, a, command);
    expect([memory, serverRefusal(server)], command.kind).toEqual([null, null]);
  };
  await run(makeCommand(K.StartWorkout, startWorkoutPayload(WF, testIsoAt(100)), at(100)));
  await seedCard(db, a, makeWorkoutExercise({ id: CF, workoutId: WF }));
  await run(makeCommand(K.AddSet, addSetPayload(SF, 1, CF), at(101)));
  await run(makeCommand(K.FinishWorkout, finishWorkoutPayload(WF, testIsoAt(110)), at(110)));
  await run(makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(120)), at(120)));
  await seedCard(db, a, makeWorkoutExercise());
  await run(makeCommand(K.AddSet, addSetPayload(P, 1), at(121)));
  await run(makeCommand(K.AddSet, addSetPayload(D, 2), at(122)));
  await run(makeCommand(K.LogSet, logSetPayload(D, testIsoAt(130)), at(130)));
  await run(makeCommand(K.StartSet, { ...setRef(P), startedAt: testIsoAt(140) }, at(140)));
};

beforeAll(async () => {
  db = await SchemaDb.create();
  a = await addAccount(db, {
    userId: TEST_ID.User,
    deviceIds: [TEST_ID.Device],
    exerciseId: TEST_ID.Exercise,
  });
  b = await addAccount(db, { userId: USER_B, deviceIds: [testUuid(5)], exerciseId: testUuid(31) });
  await buildBase();
});
afterAll(() => db.close());

/** A typed command with its payload replaced: what a malformed client could send. */
const withPayload = (command: Command, payload: Record<string, unknown>): CommandEnvelope => ({
  ...command,
  payload,
});

const PENDING_STATE = {
  status: 'pending',
  doneAt: null,
  weightKg: null,
  reps: null,
  seconds: null,
  distanceM: null,
  rpe: null,
  inputUnit: 'kg',
  inputValue: null,
  plannedRestSec: 120,
  actualRestSec: null,
} as const;

type Case = [string, (n: number) => Command | CommandEnvelope, RefusalReason];
const c = makeCommand;

const LIFECYCLE: Case[] = [
  [
    'StartWorkout with a taken id',
    (n) => c(K.StartWorkout, startWorkoutPayload(W, testIsoAt(n)), at(n)),
    'workout_exists',
  ],
  [
    'StartWorkout while one runs',
    (n) => c(K.StartWorkout, startWorkoutPayload(UNKNOWN, testIsoAt(n)), at(n)),
    'active_workout_exists',
  ],
  [
    'DiscardWorkout of an unknown workout',
    (n) => c(K.DiscardWorkout, { workoutId: UNKNOWN }, at(n)),
    'workout_not_found',
  ],
  [
    'DiscardWorkout of a finished workout',
    (n) => c(K.DiscardWorkout, { workoutId: WF }, at(n)),
    'workout_finished',
  ],
  [
    'DiscardWorkout with a done set',
    (n) => c(K.DiscardWorkout, { workoutId: W }, at(n)),
    'workout_has_done_sets',
  ],
  [
    'ClaimWorkout of a finished workout',
    (n) => c(K.ClaimWorkout, { workoutId: WF, activeDeviceId: TEST_ID.Device }, at(n)),
    'workout_finished',
  ],
  [
    'FinishWorkout before its start',
    (n) => c(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(50)), at(n)),
    'finish_before_start',
  ],
  [
    'FinishWorkout twice',
    (n) => c(K.FinishWorkout, finishWorkoutPayload(WF, testIsoAt(n)), at(n)),
    'workout_finished',
  ],
  [
    'ReopenWorkout of a running workout',
    (n) => c(K.ReopenWorkout, { workoutId: W }, at(n)),
    'workout_not_finished',
  ],
  [
    'ReopenWorkout while another runs',
    (n) => c(K.ReopenWorkout, { workoutId: WF }, at(n)),
    'active_workout_exists',
  ],
  [
    'ReopenWorkout of an unknown workout',
    (n) => c(K.ReopenWorkout, { workoutId: UNKNOWN }, at(n)),
    'workout_not_found',
  ],
];

const SETS: Case[] = [
  [
    'LogSet of an unknown set',
    (n) => c(K.LogSet, logSetPayload(UNKNOWN, testIsoAt(n)), at(n)),
    'set_not_found',
  ],
  [
    'LogSet on the wrong card',
    (n) => c(K.LogSet, { ...logSetPayload(P, testIsoAt(n)), workoutExerciseId: CF }, at(n)),
    'set_exercise_mismatch',
  ],
  [
    'LogSet of a done set',
    (n) => c(K.LogSet, logSetPayload(D, testIsoAt(n)), at(n)),
    'set_already_done',
  ],
  [
    'LogSet in a finished workout',
    (n) => c(K.LogSet, { ...logSetPayload(SF, testIsoAt(n)), workoutExerciseId: CF }, at(n)),
    'workout_finished',
  ],
  [
    'LogSet done before its start',
    (n) => c(K.LogSet, logSetPayload(P, testIsoAt(135)), at(n)),
    'set_start_after_done',
  ],
  [
    'UnlogSet of a pending set',
    (n) => c(K.UnlogSet, { ...setRef(P), restore: PENDING_STATE }, at(n)),
    'set_not_done',
  ],
  [
    'EditSet of an unknown set',
    (n) => c(K.EditSet, { ...setRef(UNKNOWN), reps: 3 }, at(n)),
    'set_not_found',
  ],
  [
    'StartSet after the set was done',
    (n) => c(K.StartSet, { ...setRef(D), startedAt: testIsoAt(200) }, at(n)),
    'set_start_after_done',
  ],
  [
    'StartSet in a finished workout',
    (n) => c(K.StartSet, { ...setRef(SF, CF), startedAt: testIsoAt(105) }, at(n)),
    'workout_finished',
  ],
  [
    'AddSet on an unknown card',
    (n) => c(K.AddSet, addSetPayload(UNKNOWN, 5, testUuid(98)), at(n)),
    'workout_exercise_not_found',
  ],
  ['AddSet with a taken id', (n) => c(K.AddSet, addSetPayload(P, 5), at(n)), 'set_exists'],
  [
    'AddSet with a taken number',
    (n) => c(K.AddSet, addSetPayload(UNKNOWN, 1), at(n)),
    'set_no_taken',
  ],
  [
    'RestoreSet of a set that exists',
    (n) => c(K.RestoreSet, { set: a.getSet(P)! }, at(n)),
    'set_exists',
  ],
  [
    'DeleteSet on the wrong card',
    (n) => c(K.DeleteSet, setRef(P, CF), at(n)),
    'set_exercise_mismatch',
  ],
];

const edit = (n: number) => c(K.EditSet, { ...setRef(P), reps: 3 }, at(n));
const INVALID: Case[] = [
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
    'EditSet with a weight finer than 0.01 kg',
    (n) => withPayload(edit(n), { ...setRef(P), weightKg: 60.123 }),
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

const runCase = async (model: MemoryModel, make: Case[1], n: number) => {
  const { memory, server } = await runBoth(db, model, make(n));
  return { memory, server: serverRefusal(server) };
};

const NUMBER_BASE = { lifecycle: 500, sets: 600, invalid: 700, stranger: 800 } as const;

describe('refusal parity: workout lifecycle', () => {
  it.each(LIFECYCLE.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(a, make, NUMBER_BASE.lifecycle + i)).toEqual({
      memory: code,
      server: code,
    });
  });
});

describe('refusal parity: sets', () => {
  it.each(SETS.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(a, make, NUMBER_BASE.sets + i)).toEqual({ memory: code, server: code });
  });
});

describe('refusal parity: malformed commands', () => {
  it.each(INVALID.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    expect(await runCase(a, make, NUMBER_BASE.invalid + i)).toEqual({ memory: code, server: code });
  });
});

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

describe('refusal parity: a stranger addresses rows of another account', () => {
  it.each(STRANGER.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
    const command = { ...make(NUMBER_BASE.stranger + i), deviceId: testUuid(5) };
    const { memory, server } = await runBoth(db, b, command);
    expect({ memory, server: serverRefusal(server) }).toEqual({ memory: code, server: code });
  });
});

describe('refusal parity: nothing changed', () => {
  it('both sides still hold the base state after every refusal', async () => {
    expect(await serverDomainState(db, TEST_ID.User)).toEqual(
      normalizeDomainState(a.domainState()),
    );
    expect(await serverDomainState(db, USER_B)).toEqual(normalizeDomainState(b.domainState()));
  });
});
