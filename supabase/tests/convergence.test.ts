// Release gate (state-model.md): the offline queue replayed on the server ends in the state
// the shared appliers produce on the phone, and a replay of the same commands changes nothing.
import {
  type ApplyResult,
  COMMAND_KIND,
  type Command,
  IMPLEMENTED_KINDS,
  type RefusalReason,
} from '@tally/shared/commands';
import { THEME_NAME, WEIGHT_UNIT } from '@tally/shared/model';
import {
  type MemoryModel,
  TEST_ID,
  inverseOf,
  makeCommand,
  makeWorkoutExercise,
  refusalOf,
  testIsoAt,
  testUuid,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLOCK, addAccount, at, seedCard, serverRefusal } from './command-pair';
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
const ACCOUNT = {
  userId: TEST_ID.User,
  deviceIds: [TEST_ID.Device, TEST_ID.OtherDevice],
  exerciseId: TEST_ID.Exercise,
};
const W = TEST_ID.Workout;
const W2 = testUuid(11);
const [S1, S2, S3] = [testUuid(41), testUuid(42), testUuid(43)];

/** The queue as the phone recorded it: every command with the refusal the phone saw. */
type Queue = { commands: Command[]; refusals: Map<string, RefusalReason | null> };

const recorder = (model: MemoryModel, queue: Queue) => {
  const record = (command: Command): ApplyResult => {
    const result = model.execute(command, CLOCK);
    queue.commands.push(command);
    queue.refusals.set(command.commandId, refusalOf(result));
    return result;
  };
  const undo = (result: ApplyResult, n: number): ApplyResult => {
    const inverse = inverseOf(result, at(n));
    if (inverse === null) throw new Error('the scripted command has no inverse');
    return record(inverse);
  };
  return { record, undo };
};

/** A session over all 14 kinds, with inverse round trips and refusals on the way. */
const recordSession = (model: MemoryModel, queue: Queue): void => {
  const { record, undo } = recorder(model, queue);
  const settings = record(
    makeCommand(
      K.UpdateSettings,
      { displayUnit: WEIGHT_UNIT.Lb, theme: THEME_NAME.Night },
      at(101),
    ),
  );
  record(makeCommand(K.AddSet, addSetPayload(S1, 1), at(102)));
  record(makeCommand(K.AddSet, addSetPayload(S2, 2), at(103)));
  record(makeCommand(K.AddSet, addSetPayload(S3, 3), at(104)));
  record(makeCommand(K.StartSet, { ...setRef(S1), startedAt: testIsoAt(105) }, at(105)));
  undo(record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(130)), at(130))), 132);
  const heavier = {
    weightKg: 102.5,
    rpe: 8.5,
    inputUnit: WEIGHT_UNIT.Lb,
    inputValue: 226,
    actualRestSec: 150,
  };
  record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(140), heavier), at(140)));
  const edit = record(
    makeCommand(K.EditSet, { ...setRef(S1), reps: 6, weightKg: 102.25 }, at(141)),
  );
  record(makeCommand(K.LogSet, logSetPayload(S1, testIsoAt(142)), at(142)));
  undo(record(makeCommand(K.DeleteSet, setRef(S2), at(150))), 152);
  record(makeCommand(K.DeleteSet, setRef(S3), at(153)));
  record(makeCommand(K.LogUiEvent, uiEventPayload(testUuid(60), 154), at(154)));
  const claim = { workoutId: W, activeDeviceId: TEST_ID.OtherDevice };
  undo(record(makeCommand(K.ClaimWorkout, claim, at(160))), 162);
  record(makeCommand(K.LogSet, logSetPayload(S2, testIsoAt(170)), at(170)));
  record(makeCommand(K.FinishWorkout, finishWorkoutPayload(W, testIsoAt(200)), at(200)));
  record(makeCommand(K.StartSet, { ...setRef(S2), startedAt: testIsoAt(201) }, at(201)));
  undo(record(makeCommand(K.ReopenWorkout, { workoutId: W }, at(210))), 212);
  undo(record(makeCommand(K.StartWorkout, startWorkoutPayload(W2, testIsoAt(220)), at(220))), 222);
  undo(settings, 230);
  undo(edit, 231);
};

let db: SchemaDb;
let model: MemoryModel;
const queue: Queue = { commands: [], refusals: new Map() };
let serverRefusals: Map<unknown, string | null>;

beforeAll(async () => {
  db = await SchemaDb.create();
  model = await addAccount(db, ACCOUNT);
  const start = recorder(model, queue).record(
    makeCommand(K.StartWorkout, startWorkoutPayload(W, testIsoAt(100)), at(100)),
  );
  expect(start.ok).toBe(true);
  await db.applyCommands(ACCOUNT.userId, queue.commands);
  await seedCard(db, model, makeWorkoutExercise({ clientTs: testIsoAt(100) }));
  recordSession(model, queue);
  // The outbox may arrive in any order: the server orders by clientTs.
  const { results } = await db.applyCommands(
    ACCOUNT.userId,
    [...queue.commands.slice(1)].reverse(),
  );
  serverRefusals = new Map(results.map((r) => [r.commandId, serverRefusal(r)]));
});
afterAll(() => db.close());

describe('convergence: shared appliers and SQL apply_commands', () => {
  it('the scripted queue covers every implemented kind', () => {
    const kinds = new Set(queue.commands.map((command) => command.kind));
    expect([...kinds].sort()).toEqual([...IMPLEMENTED_KINDS].sort());
  });

  it('the scripted queue includes refusals, so both sides refuse alike', () => {
    expect([...queue.refusals.values()].filter((r) => r !== null)).toEqual([
      'set_already_done',
      'workout_finished',
    ]);
  });

  it('every command is applied or refused with the same code on both sides', () => {
    for (const command of queue.commands.slice(1)) {
      expect(serverRefusals.get(command.commandId), command.kind).toBe(
        queue.refusals.get(command.commandId),
      );
    }
  });

  it('Postgres rows equal the domain state of the memory model', async () => {
    const server = await serverDomainState(db, ACCOUNT.userId);
    expect(server).toEqual(normalizeDomainState(model.domainState()));
  });

  it('a replay of the whole queue is a duplicate and changes nothing', async () => {
    const before = await serverDomainState(db, ACCOUNT.userId);
    const { results } = await db.applyCommands(ACCOUNT.userId, queue.commands);
    expect(results.every((r) => r.duplicate === true)).toBe(true);
    expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(before);
    const log = await db.admin<{ n: number }>('select count(*)::int as n from public.command_log');
    expect(log[0]?.n).toBe(queue.commands.length);
  });

  it('the inverse round trips leave the restored set as it was deleted', async () => {
    const rows = await db.admin('select set_no, status from public.sets where id = $1', [S2]);
    expect(rows).toEqual([{ set_no: 2, status: 'done' }]);
  });
});

describe('convergence: one batch per command', () => {
  it('sending the queue command by command ends in the same state', async () => {
    const other = await SchemaDb.create();
    try {
      const twin = await addAccount(other, ACCOUNT);
      const [first, ...rest] = queue.commands;
      await other.applyCommands(ACCOUNT.userId, [first]);
      await seedCard(other, twin, makeWorkoutExercise({ clientTs: testIsoAt(100) }));
      for (const command of rest) await other.applyCommands(ACCOUNT.userId, [command]);
      expect(await serverDomainState(other, ACCOUNT.userId)).toEqual(
        await serverDomainState(db, ACCOUNT.userId),
      );
    } finally {
      await other.close();
    }
  });
});
