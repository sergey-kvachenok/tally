// Equivalence of the row-change path (0051): the scripted single-phone session of the
// convergence suite, and "Start new" with its Undo (bring-back) and a lost-set restore, each
// command sent with the changes the shared appliers wrote on the phone, leave Postgres in the
// memory model's domain state; a replay changes nothing.
import { COMMAND_KIND, type Command, type RowChange } from '@tally/shared/commands';
import {
  type MemoryModel,
  TEST_ID,
  inverseOf,
  makeCommand,
  testIsoAt,
} from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CLOCK, addAccount, at } from './command-pair';
import { logSetPayload, startWorkoutPayload } from './command-payloads';
import { type Queue, SESSION_ID, recordSession, recorder } from './convergence-session';
import { serverDomainState } from './domain-projection';
import { type CommandResult, SchemaDb } from './harness';
import { capturingChanges, withChanges } from './row-changes';
import * as StartNew from './start-new-scenario';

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

/** The phone applies each command (refusing none) and returns what it sends: envelopes with changes. */
const phoneSends = (phone: MemoryModel, commands: Command[]) => {
  const changes = new Map<string, readonly RowChange[]>();
  const capture = capturingChanges(phone, changes);
  return commands.map((command) => {
    const result = capture.execute(command, CLOCK);
    if (!result.ok) throw new Error(`the phone refused ${command.kind}: ${result.refusal}`);
    return { result, envelope: withChanges(command, changes.get(command.commandId) ?? []) };
  });
};

describe.each([
  ['without a done set', []],
  [
    'with a done set',
    [
      makeCommand(
        COMMAND_KIND.LogSet,
        logSetPayload(StartNew.S1, testIsoAt(150)),
        StartNew.on(StartNew.A, 150),
      ),
    ],
  ],
])('apply_row_changes: "Start new" and its Undo, %s', (_, online: Command[]) => {
  it('bring-back and a lost-set restore end where the phone ends', async () => {
    const db = await SchemaDb.create();
    try {
      const phone = await addAccount(db, StartNew.ACCOUNT);
      const start = makeCommand(
        COMMAND_KIND.StartWorkout,
        { ...startWorkoutPayload(StartNew.W2, testIsoAt(201)), replaces: StartNew.W },
        StartNew.on(StartNew.A, 201),
      );
      const sent = phoneSends(phone, [...StartNew.BASE, ...online]);
      const [started] = phoneSends(phone, [start]);
      const undo = started && inverseOf(started.result, StartNew.on(StartNew.A, 203));
      if (!started || !undo) throw new Error('"Start new" applies and has an inverse');
      sent.push(started);
      sent.push(...phoneSends(phone, [undo]));
      // A lost set: its snapshot is taken, the set deleted, then logged with the snapshot.
      const restore = StartNew.restoreOn(phone, StartNew.S3);
      const set = { setId: StartNew.S3, workoutExerciseId: StartNew.D };
      sent.push(
        ...phoneSends(phone, [
          makeCommand(COMMAND_KIND.DeleteSet, set, StartNew.on(StartNew.A, 204)),
          makeCommand(
            COMMAND_KIND.LogSet,
            { ...logSetPayload(StartNew.S3, testIsoAt(205)), ...set, restore },
            StartNew.on(StartNew.A, 205),
          ),
        ]),
      );
      const { results: answers } = await db.applyCommands(
        StartNew.ACCOUNT.userId,
        sent.map((s) => s.envelope),
      );
      expect(answers.filter((r) => r.result !== 'applied')).toEqual([]);
      expect(await serverDomainState(db, StartNew.ACCOUNT.userId)).toEqual(phone.domainState());
      expect(phone.getWorkout(StartNew.W2)).toBeNull();
      expect(phone.getSet(StartNew.S3)?.status).toBe('done');
    } finally {
      await db.close();
    }
  });
});
