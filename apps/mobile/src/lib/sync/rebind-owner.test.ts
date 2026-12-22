import { COMMAND_KIND, ROW_CHANGE_OP, type SentCommand } from '@tally/shared/commands';
import { TABLE_NAME } from '@tally/shared/model';
import { makeCommand, makeSettings, TEST_ID, TEST_NOW, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import type { LocalDb } from '../db/local-db';
import { enqueueCommand, markOutboxRefused } from '../db/outbox';
import { OUTBOX_COLUMN, OUTBOX_TABLE } from '../db/schema/local';
import { readSyncMeta, SYNC_META_KEY, SYNC_META_TABLE, writeSyncMeta } from '../db/sync-meta';
import { countingDb } from '../db/testing/counting-db';
import { failingDb, INJECTED_FAILURE } from '../db/testing/failing-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { seedChanges } from '../db/testing/seed';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { writeRowChanges } from '../db/write-row-changes';
import { rebindOwner } from './rebind-owner';
import { writeRegistrationSeed } from './registration';

// The replacement of the provisional owner (rebind-owner.ts) over a phone's whole database.

const PROVISIONAL = testUuid(700);
const ACCOUNT = TEST_ID.User;

/** A waiting command whose payload text holds the provisional id, as a note a user typed could. */
const queued = (n: number, owner: string): SentCommand => ({
  ...makeCommand(COMMAND_KIND.UpdateSettings, { note: `about ${PROVISIONAL}` } as never, {
    commandId: testUuid(800 + n),
  }),
  changes: [
    {
      table: TABLE_NAME.UserSettings,
      op: ROW_CHANGE_OP.Update,
      id: owner,
      patch: { theme: 'night' },
      clientTs: TEST_NOW,
    },
    {
      table: TABLE_NAME.UserSettings,
      op: ROW_CHANGE_OP.Upsert,
      id: owner,
      row: { userId: owner, theme: PROVISIONAL },
      clientTs: TEST_NOW,
    },
  ],
});

const settingsRowOf = (owner: string) => ({
  ...makeSettings({ userId: owner }),
  clientTs: TEST_NOW,
  updatedAt: TEST_NOW,
});

/** A phone before its account: its settings row, the registration's seed and `commands` waiting. */
const unboundPhone = (raw: LocalDb, commands: number): void => {
  writeSyncMeta(raw, SYNC_META_KEY.ProvisionalOwnerId, PROVISIONAL);
  writeRowChanges(raw, seedChanges({ [TABLE_NAME.UserSettings]: [settingsRowOf(PROVISIONAL)] }));
  writeRegistrationSeed(raw, settingsRowOf(PROVISIONAL));
  for (let n = 0; n < commands; n += 1) enqueueCommand(raw, queued(n, PROVISIONAL));
};

const setup = (commands = 2) => {
  const db = failingDb(openMigratedNodeDb());
  unboundPhone(db, commands);
  return db;
};

const envelopesOf = (db: LocalDb): unknown[] =>
  db
    .all(
      `SELECT ${OUTBOX_COLUMN.envelope} AS text FROM ${OUTBOX_TABLE} ORDER BY ${OUTBOX_COLUMN.seq}`,
    )
    .map((row) => JSON.parse(String(row.text)) as unknown);

describe('rebindOwner', () => {
  it('makes the rows, the waiting changes and the seed the account’s, and nothing else', () => {
    const db = setup();
    markOutboxRefused(db, testUuid(801), 'invalid_payload');
    const before = snapshotLocalDb(db);
    expect(rebindOwner(db, ACCOUNT)).toEqual({ ok: true });
    const after = snapshotLocalDb(db);
    expect(after[TABLE_NAME.UserSettings]).toEqual(
      before[TABLE_NAME.UserSettings]?.map((row) => ({ ...row, user_id: ACCOUNT })),
    );
    // Only the owner fields changed: the same id inside a payload and in another field stays.
    expect(envelopesOf(db)).toEqual([queued(0, ACCOUNT), queued(1, ACCOUNT)]);
    const withoutEnvelope = (rows: (typeof before)[string] | undefined) =>
      rows?.map((row) => ({ ...row, [OUTBOX_COLUMN.envelope]: null }));
    expect(withoutEnvelope(after[OUTBOX_TABLE])).toEqual(withoutEnvelope(before[OUTBOX_TABLE]));
    expect(JSON.parse(readSyncMeta(db, SYNC_META_KEY.FirstSettingsRow) ?? 'null')).toEqual(
      settingsRowOf(ACCOUNT),
    );
    expect(readSyncMeta(db, SYNC_META_KEY.UserId)).toBe(ACCOUNT);
    expect(readSyncMeta(db, SYNC_META_KEY.ProvisionalOwnerId)).toBeNull();
  });

  it.each([
    ['the rows', `UPDATE ${TABLE_NAME.UserSettings}`],
    ['the envelopes', `UPDATE ${OUTBOX_TABLE}`],
    ['the seed or the user', `INSERT INTO ${SYNC_META_TABLE}`],
    ['the provisional id', `DELETE FROM ${SYNC_META_TABLE}`],
  ])('a failure while writing %s leaves the phone as it was; the next try succeeds', (_, text) => {
    const db = setup();
    const before = snapshotLocalDb(db);
    db.failOnce(text);
    expect(() => rebindOwner(db, ACCOUNT)).toThrow(INJECTED_FAILURE);
    expect(snapshotLocalDb(db)).toEqual(before);
    expect(rebindOwner(db, ACCOUNT)).toEqual({ ok: true });
  });

  it.each([
    [
      'a row of the account is there already',
      (db: LocalDb) => {
        writeRowChanges(db, seedChanges({ [TABLE_NAME.UserSettings]: [settingsRowOf(ACCOUNT)] }));
      },
    ],
    [
      'a waiting envelope cannot be read',
      (db: LocalDb) => {
        db.run(`UPDATE ${OUTBOX_TABLE} SET ${OUTBOX_COLUMN.envelope} = '{}'`);
      },
    ],
    [
      'a waiting change is of a table the phone has not',
      (db: LocalDb) => {
        const command = queued(9, PROVISIONAL);
        const changes = command.changes.map((change) => ({ ...change, table: 'unknown' }));
        enqueueCommand(db, { ...command, changes });
      },
    ],
  ])('refuses and changes nothing when %s', (_, spoil) => {
    const db = setup();
    spoil(db);
    const before = snapshotLocalDb(db);
    expect(rebindOwner(db, ACCOUNT)).toMatchObject({ ok: false });
    expect(snapshotLocalDb(db)).toEqual(before);
  });

  it('runs as many statements for a long queue as for a short one', () => {
    const statementsFor = (commands: number): number => {
      const db = countingDb(setup(commands));
      rebindOwner(db, ACCOUNT);
      return db.statements();
    };
    expect(statementsFor(100)).toBe(statementsFor(1));
  });
});
