// Release gate (state-model.md): the offline queue replayed on the server ends in the state
// the shared appliers produce on the phone, and a replay of the same commands changes nothing.
import { COMMAND_KIND, SERVER_KINDS } from '@tally/shared/commands';
import { type MemoryModel, TEST_ID, makeCommand, testIsoAt } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, at, serverRefusal } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { type Queue, SESSION_ID, recordSession, recorder } from './convergence-session';
import { serverDomainState } from './domain-projection';
import { SchemaDb } from './harness';

const K = COMMAND_KIND;
const ACCOUNT = {
  userId: TEST_ID.User,
  deviceIds: [TEST_ID.Device, TEST_ID.OtherDevice],
  exerciseId: TEST_ID.Exercise,
};
const W = SESSION_ID.Workout;
const [, S2] = SESSION_ID.Sets;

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
  it('the scripted queue covers every server kind', () => {
    const kinds = new Set(queue.commands.map((command) => command.kind));
    expect([...kinds].sort()).toEqual([...SERVER_KINDS].sort());
  });

  it('the scripted queue includes refusals, so both sides refuse alike', () => {
    expect([...queue.refusals.values()].filter((r) => r !== null)).toEqual([
      'set_already_done',
      'workout_finished',
      'workout_not_found',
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
    expect(server).toEqual(model.domainState());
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
      await addAccount(other, ACCOUNT);
      const [first, ...rest] = queue.commands;
      await other.applyCommands(ACCOUNT.userId, [first]);
      for (const command of rest) await other.applyCommands(ACCOUNT.userId, [command]);
      expect(await serverDomainState(other, ACCOUNT.userId)).toEqual(
        await serverDomainState(db, ACCOUNT.userId),
      );
    } finally {
      await other.close();
    }
  });
});
