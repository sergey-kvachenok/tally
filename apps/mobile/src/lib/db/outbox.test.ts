import { COMMAND_KIND, REFUSAL_REASON } from '@tally/shared/commands';
import { makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import {
  countOutbox,
  countPending,
  enqueueCommand,
  markOutboxRefused,
  readOutboxBatch,
  removeFromOutbox,
} from './outbox';
import { openMigratedNodeDb } from './testing/node-local-db';

const command = (n: number, seconds: number) =>
  makeCommand(
    COMMAND_KIND.UpdateSettings,
    { restTimerEnabled: n % 2 === 0 },
    { commandId: testUuid(n), clientTs: testIsoAt(seconds) },
  );

const filled = () => {
  const db = openMigratedNodeDb();
  enqueueCommand(db, command(103, 1));
  enqueueCommand(db, command(102, 3));
  enqueueCommand(db, command(101, 2));
  enqueueCommand(db, command(104, 0));
  return db;
};

describe('outbox', () => {
  it('orders by clientTs, then by command id', () => {
    const db = filled();
    enqueueCommand(db, command(100, 2));
    const ids = readOutboxBatch(db, 10).map((e) => e.commandId);
    expect(ids).toEqual([
      testUuid(104),
      testUuid(103),
      testUuid(100),
      testUuid(101),
      testUuid(102),
    ]);
  });

  it('limits a batch and keeps the full envelope', () => {
    const [first] = readOutboxBatch(filled(), 1);
    expect(JSON.parse(first!.envelope)).toEqual(command(104, 0));
  });

  it('enqueues a command id once', () => {
    const db = filled();
    enqueueCommand(db, command(101, 2));
    expect(countPending(db)).toBe(4);
  });

  it('removes confirmed rows and keeps refused ones out of the send order', () => {
    const db = filled();
    removeFromOutbox(db, [testUuid(101)]);
    markOutboxRefused(db, testUuid(102), REFUSAL_REASON.SettingsNotFound);
    expect(readOutboxBatch(db, 10).map((e) => e.commandId)).toEqual([testUuid(104), testUuid(103)]);
    expect(countOutbox(db)).toEqual({ pending: 2, refused: 1 });
  });
});
