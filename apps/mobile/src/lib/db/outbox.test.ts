import { COMMAND_KIND, REFUSAL_REASON, toSentCommand } from '@tally/shared/commands';
import { makeCommand, TEST_NOW, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from './local-db';
import {
  countOutbox,
  countPending,
  enqueueCommand,
  markOutboxRefused,
  readOutboxBatch,
  removeFromOutbox,
} from './outbox';
import { OUTBOX_COLUMN, OUTBOX_TABLE } from './schema/local';
import { openMigratedNodeDb } from './testing/node-local-db';

const queued = (n: number, clientTs: string) =>
  toSentCommand(
    makeCommand(
      COMMAND_KIND.UpdateSettings,
      { restTimerEnabled: n % 2 === 0 },
      { commandId: testUuid(n), clientTs },
    ),
    [],
  );

const filled = () => {
  const db = openMigratedNodeDb();
  enqueueCommand(db, queued(103, testIsoAt(1)));
  enqueueCommand(db, queued(102, testIsoAt(3)));
  enqueueCommand(db, queued(101, testIsoAt(2)));
  enqueueCommand(db, queued(104, testIsoAt(0)));
  return db;
};

const idsInSendOrder = (db: LocalDb) => readOutboxBatch(db, 10).map((e) => e.commandId);

const seqOf = (db: LocalDb, n: number): unknown =>
  db.all(`SELECT ${OUTBOX_COLUMN.seq} FROM ${OUTBOX_TABLE} WHERE ${OUTBOX_COLUMN.commandId} = ?`, [
    testUuid(n),
  ])[0]?.[OUTBOX_COLUMN.seq];

describe('outbox', () => {
  it('orders by clientTs, then by dispatch order, never by command id', () => {
    const db = filled();
    // Ids that sort against the order they are queued in, on one clientTs.
    for (const n of [99, 98, 97]) enqueueCommand(db, queued(n, testIsoAt(2)));
    expect(idsInSendOrder(db)).toEqual([
      testUuid(104),
      testUuid(103),
      testUuid(101),
      testUuid(99),
      testUuid(98),
      testUuid(97),
      testUuid(102),
    ]);
  });

  it('limits a batch and keeps the command as it is sent, row changes included', () => {
    const [first] = readOutboxBatch(filled(), 1);
    expect(JSON.parse(String(first?.envelope))).toEqual(queued(104, testIsoAt(0)));
  });

  it('enqueues a command id once', () => {
    const db = filled();
    enqueueCommand(db, queued(101, testIsoAt(2)));
    expect(countPending(db)).toBe(4);
  });

  it('removes confirmed rows; while a refused one waits, nothing is sendable', () => {
    const db = filled();
    removeFromOutbox(db, [testUuid(101)]);
    expect(idsInSendOrder(db)).toEqual([testUuid(104), testUuid(103), testUuid(102)]);
    markOutboxRefused(db, testUuid(102), REFUSAL_REASON.SettingsNotFound);
    expect(idsInSendOrder(db)).toEqual([]);
    expect(countOutbox(db)).toEqual({ pending: 2, refused: 1 });
  });

  it('never hands out a sequence number again, the queue emptied in between', () => {
    const db = openMigratedNodeDb();
    enqueueCommand(db, queued(1, TEST_NOW));
    enqueueCommand(db, queued(2, TEST_NOW));
    removeFromOutbox(db, [testUuid(1), testUuid(2)]);
    enqueueCommand(db, queued(3, TEST_NOW));
    expect([seqOf(db, 3)]).toEqual([3]);
  });

  it('takes the number of a rolled-back enqueue back with it', () => {
    const db = openMigratedNodeDb();
    enqueueCommand(db, queued(1, TEST_NOW));
    expect(() => {
      db.transaction(() => {
        enqueueCommand(db, queued(2, TEST_NOW));
        throw new Error('the gesture failed');
      });
    }).toThrow('the gesture failed');
    enqueueCommand(db, queued(3, TEST_NOW));
    expect([seqOf(db, 1), seqOf(db, 2), seqOf(db, 3)]).toEqual([1, undefined, 2]);
  });
});
