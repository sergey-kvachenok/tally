import { COMMAND_KIND } from '@tally/shared/commands';
import { makeCommand, testIsoAt, testUuid, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import {
  bumpOutboxAttempts,
  countOutbox,
  countPending,
  HELD_BY,
  enqueueCommand,
  healCorruptTouched,
  markOutboxRefused,
  readHeldTouched,
  readOutboxBatch,
  removeFromOutbox,
} from './outbox';
import { openMigratedNodeDb } from './testing/node-local-db';
import { touchedKey } from './touched-rows';

const command = (n: number, seconds: number) =>
  makeCommand(
    COMMAND_KIND.UpdateSettings,
    { soundEnabled: n % 2 === 0 },
    { commandId: testUuid(n), clientTs: testIsoAt(seconds) },
  );

const filled = () => {
  const db = openMigratedNodeDb();
  enqueueCommand(db, command(103, 1), []);
  enqueueCommand(db, command(102, 3), []);
  enqueueCommand(db, command(101, 2), []);
  enqueueCommand(db, command(104, 0), []);
  return db;
};

describe('outbox', () => {
  it('orders by clientTs', () => {
    const ids = readOutboxBatch(filled(), 10).map((e) => e.commandId);
    expect(ids).toEqual([testUuid(104), testUuid(103), testUuid(101), testUuid(102)]);
  });

  it('limits a batch and keeps the full envelope', () => {
    const [first] = readOutboxBatch(filled(), 1);
    expect(JSON.parse(first!.envelope)).toEqual(command(104, 0));
  });

  it('enqueues a command id once', () => {
    const db = filled();
    enqueueCommand(db, command(101, 2), []);
    expect(countPending(db)).toBe(4);
  });

  it('removes confirmed rows and keeps refused ones out of the send order and counts', () => {
    const db = filled();
    removeFromOutbox(db, [testUuid(101)]);
    markOutboxRefused(db, testUuid(102), 'settings_not_found');
    expect(readOutboxBatch(db, 10).map((e) => e.commandId)).toEqual([testUuid(104), testUuid(103)]);
    expect(countPending(db)).toBe(2);
  });

  it('counts quarantined rows apart, and holds their rows like pending ones', () => {
    const db = openMigratedNodeDb();
    const refusedRow = { table: 'user_settings' as const, id: TEST_ID.User };
    const waitingRow = { table: 'user_settings' as const, id: TEST_ID.OtherUser };
    enqueueCommand(db, command(101, 1), [refusedRow]);
    enqueueCommand(db, command(102, 2), [waitingRow]);
    markOutboxRefused(db, testUuid(101), 'settings_not_found');
    expect(countOutbox(db)).toEqual({ pending: 1, quarantined: 1 });
    expect([...readHeldTouched(db)].sort()).toEqual(
      [touchedKey(refusedRow), touchedKey(waitingRow)].sort(),
    );
    expect([...readHeldTouched(db, HELD_BY.Sendable)]).toEqual([touchedKey(waitingRow)]);
    expect([...readHeldTouched(db, HELD_BY.Quarantined)]).toEqual([touchedKey(refusedRow)]);
  });

  it('counts attempts', () => {
    const db = filled();
    bumpOutboxAttempts(db, [testUuid(104), testUuid(103)]);
    bumpOutboxAttempts(db, [testUuid(104)]);
    expect(readOutboxBatch(db, 2).map((e) => e.attempts)).toEqual([2, 1]);
  });

  it('resets an unreadable touched column once, never throwing on read', () => {
    const db = filled();
    db.run("UPDATE outbox SET touched = 'not json' WHERE command_id = ?", [testUuid(101)]);
    expect(readHeldTouched(db).size).toBe(0);
    expect(healCorruptTouched(db)).toEqual([testUuid(101)]);
    expect(healCorruptTouched(db)).toEqual([]);
  });
});
