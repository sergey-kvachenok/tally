// The shared base of the refusal-parity suites: user A with a finished workout (card CF, set
// SF) and a running one (card C, pending set P started at 140 s, done set D), user B empty,
// both sides (memory model + Postgres) built by the same commands.
import {
  COMMAND_KIND,
  type Command,
  type CommandEnvelope,
  type RefusalReason,
} from '@tally/shared/commands';
import {
  type MemoryModel,
  TEST_ID,
  addExercisePayload,
  makeCardSet,
  makeCommand,
  makeWorkoutExercise,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { addAccount, at, runBoth, seedCard, serverRefusal } from './command-pair';
import {
  addSetPayload,
  finishWorkoutPayload,
  logSetPayload,
  setRef,
  startWorkoutPayload,
} from './command-payloads';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;

export const BASE_ID = {
  Workout: TEST_ID.Workout,
  FinishedWorkout: testUuid(12),
  Card: TEST_ID.Card,
  FinishedCard: testUuid(21),
  PendingSet: testUuid(44),
  DoneSet: testUuid(45),
  FinishedSet: testUuid(46),
  Unknown: testUuid(99),
  UserB: TEST_ID.OtherUser,
  DeviceB: testUuid(5),
} as const;

export type RefusalBase = { db: SchemaDb; a: MemoryModel; b: MemoryModel };

/** A refusal case: its title, the command for step n, the code both sides must give. */
export type Case = [string, (n: number) => Command | CommandEnvelope, RefusalReason];

/** A typed command with its payload replaced: what a malformed client could send. */
export const withPayload = (
  command: Command,
  payload: Record<string, unknown>,
): CommandEnvelope => ({ ...command, payload });

/** The state UnlogSet restores for a never-logged set planned with 120 s rest. */
export const PENDING_STATE = {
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

const buildBase = async ({ db, a }: RefusalBase): Promise<void> => {
  const { Workout: W, FinishedWorkout: WF, FinishedCard: CF } = BASE_ID;
  const run = async (command: Command) => {
    const { memory, server } = await runBoth(db, a, command);
    expect([memory, serverRefusal(server)], command.kind).toEqual([null, null]);
  };
  await run(makeCommand(K.StartWorkout, startWorkoutPayload(WF, testIsoAt(100)), at(100)));
  await seedCard(db, a, makeWorkoutExercise({ id: CF, workoutId: WF }));
  await run(makeCommand(K.AddSet, addSetPayload(BASE_ID.FinishedSet, 1, CF), at(101)));
  await run(makeCommand(K.FinishWorkout, finishWorkoutPayload(WF, testIsoAt(110)), at(110)));
  await run(makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(120)), at(120)));
  await seedCard(db, a, makeWorkoutExercise());
  await run(makeCommand(K.AddSet, addSetPayload(BASE_ID.PendingSet, 1), at(121)));
  await run(makeCommand(K.AddSet, addSetPayload(BASE_ID.DoneSet, 2), at(122)));
  await run(makeCommand(K.LogSet, logSetPayload(BASE_ID.DoneSet, testIsoAt(130)), at(130)));
  const start = { ...setRef(BASE_ID.PendingSet), startedAt: testIsoAt(140) };
  await run(makeCommand(K.StartSet, start, at(140)));
};

export const createRefusalBase = async (): Promise<RefusalBase> => {
  const db = await SchemaDb.create();
  const a = await addAccount(db, {
    userId: TEST_ID.User,
    deviceIds: [TEST_ID.Device],
    exerciseId: TEST_ID.Exercise,
  });
  const b = await addAccount(db, {
    userId: BASE_ID.UserB,
    deviceIds: [BASE_ID.DeviceB],
    exerciseId: testUuid(31),
  });
  const base = { db, a, b };
  await buildBase(base);
  return base;
};

/** Runs case n on both sides as the model's user; answers both refusal codes. */
export const runCase = async (
  { db }: RefusalBase,
  model: MemoryModel,
  command: Command | CommandEnvelope,
) => {
  const { memory, server } = await runBoth(db, model, command);
  return { memory, server: serverRefusal(server) };
};

/** After refusals only, both accounts still hold the same rows on both sides. */
export const expectBaseUnchanged = async ({ db, a, b }: RefusalBase): Promise<void> => {
  expect(await serverDomainState(db, a.userId)).toEqual(a.domainState());
  expect(await serverDomainState(db, b.userId)).toEqual(b.domainState());
};

/** A describe block of refusal cases, run as user A, or as user B from B's own device. */
export const describeParity = (
  title: string,
  cases: readonly Case[],
  step: number,
  base: () => RefusalBase,
  asStranger = false,
): void => {
  describe(title, () => {
    it.each(cases.map((row, i) => [...row, i] as const))('%s → %s', async (_, make, code, i) => {
      const command = make(step + i);
      const outcome = asStranger
        ? await runCase(base(), base().b, { ...command, deviceId: BASE_ID.DeviceB })
        : await runCase(base(), base().a, command);
      expect(outcome).toEqual({ memory: code, server: code });
    });
  });
};

/** A base whose running workout also has a workout note (id BASE_NOTE_ID). */
export const BASE_NOTE_ID = testUuid(73);
export const createRefusalBaseWithNote = async (): Promise<RefusalBase> => {
  const base = await createRefusalBase();
  const note = {
    noteId: BASE_NOTE_ID,
    workoutId: BASE_ID.Workout,
    workoutExerciseId: null,
    text: 'Base note',
  };
  const { memory, server } = await runBoth(
    base.db,
    base.a,
    makeCommand(COMMAND_KIND.AddNote, note, at(690)),
  );
  expect([memory, serverRefusal(server)]).toEqual([null, null]);
  return base;
};

/** User B's own workout, card, set and note: resources A must never reach. */
export const STRANGER_ROWS = {
  Workout: testUuid(13),
  Card: testUuid(25),
  Set: testUuid(49),
  Note: testUuid(74),
  Exercise: testUuid(31),
} as const;

/** Builds STRANGER_ROWS for user B on both sides, from B's own device. */
export const addStrangerRows = async ({ db, b }: RefusalBase): Promise<void> => {
  const { Workout, Card, Set, Note, Exercise } = STRANGER_ROWS;
  const asB = (n: number) => ({ ...at(n), deviceId: BASE_ID.DeviceB });
  const card = addExercisePayload(Card, 0, {
    workoutId: Workout,
    exerciseId: Exercise,
    sets: [makeCardSet({ id: Set })],
  });
  const note = { noteId: Note, workoutId: Workout, workoutExerciseId: null, text: 'B' };
  for (const command of [
    makeCommand(K.StartWorkout, startWorkoutPayload(Workout, testIsoAt(680)), asB(680)),
    makeCommand(K.AddExercise, card, asB(681)),
    makeCommand(K.AddNote, note, asB(682)),
  ]) {
    const { memory, server } = await runBoth(db, b, command);
    expect([memory, serverRefusal(server)], command.kind).toEqual([null, null]);
  }
};
