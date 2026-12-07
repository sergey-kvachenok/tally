// Equivalence of the row-change path (0051): the scripted single-phone session of the
// convergence suite, each command sent with the changes the shared appliers wrote on the
// phone, leaves Postgres in the memory model's domain state; a replay changes nothing.
import { COMMAND_KIND, type RowChange } from '@tally/shared/commands';
import { type MemoryModel, TEST_ID, makeCommand, testIsoAt } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { addAccount, at } from './command-pair';
import { startWorkoutPayload } from './command-payloads';
import { type Queue, SESSION_ID, recordSession, recorder } from './convergence-session';
import { serverDomainState } from './domain-projection';
import { type CommandResult, SchemaDb } from './harness';
import { capturingChanges, withChanges } from './row-changes';

const ACCOUNT = {
  userId: TEST_ID.User,
  deviceIds: [TEST_ID.Device, TEST_ID.OtherDevice],
  exerciseId: TEST_ID.Exercise,
};

let db: SchemaDb;
let model: MemoryModel;
let envelopes: ReturnType<typeof withChanges>[];
let results: CommandResult[];

beforeAll(async () => {
  db = await SchemaDb.create();
  model = await addAccount(db, ACCOUNT);
  const changes = new Map<string, readonly RowChange[]>();
  const phone = capturingChanges(model, changes);
  const queue: Queue = { commands: [], refusals: new Map() };
  const start = startWorkoutPayload(SESSION_ID.Workout, testIsoAt(100));
  recorder(phone, queue).record(makeCommand(COMMAND_KIND.StartWorkout, start, at(100)));
  recordSession(phone, queue);
  // The phone sends only what it applied; a command it refused never enters the outbox.
  envelopes = queue.commands.flatMap((command) => {
    const written = changes.get(command.commandId);
    return written === undefined ? [] : [withChanges(command, written)];
  });
  ({ results } = await db.applyCommands(ACCOUNT.userId, [...envelopes].reverse()));
});
afterAll(() => db.close());

describe('apply_row_changes: one phone session', () => {
  it('every command the phone applied is applied on the server', () => {
    expect(envelopes.length).toBeGreaterThan(40);
    expect(results.filter((r) => r.result !== 'applied')).toEqual([]);
  });

  it('Postgres rows equal the domain state of the memory model', async () => {
    expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(model.domainState());
  });

  it('a replay of the whole queue is a duplicate and changes nothing', async () => {
    const before = await serverDomainState(db, ACCOUNT.userId);
    const replay = await db.applyCommands(ACCOUNT.userId, envelopes);
    expect(replay.results.every((r) => r.duplicate === true)).toBe(true);
    expect(await serverDomainState(db, ACCOUNT.userId)).toEqual(before);
    const log = await db.admin<{ n: number }>('select count(*)::int as n from public.command_log');
    expect(log[0]?.n).toBe(envelopes.length);
  });
});
