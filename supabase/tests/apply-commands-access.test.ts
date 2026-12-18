import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TEST_ID, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { sqlLiteral } from '../schema/sql-text';
import { CLIENT_ROLE, SchemaDb, SQLSTATE, sqlStateOf } from './harness';
import {
  callerOf,
  logOf,
  seedAccount,
  send,
  SEND_SQL,
  settingsCommand,
  settingsRow,
} from './write-path';

// Standing proof 1 for apply_commands and command_log (docs/acceptance.md): the owner writes its
// own row; a signed-out caller, or one with no subject, writes nothing; a stranger cannot write
// the owner's row, whether or not it exists, and its refusal stays in its own log; a stranger's
// copy of the owner's command id is a command of its own; no client reads the log.

const OWNER = TEST_ID.User;
const STRANGER = TEST_ID.OtherUser;
const NO_SETTINGS = testUuid(260);
const STRANGER_DEVICE = testUuid(261);
const owner = callerOf(OWNER);
const stranger = callerOf(STRANGER);

/** The stranger's command aimed at `target`'s settings row. */
const aimedAt = (n: number, target: string) => {
  const command = settingsCommand(
    n,
    { theme: 'night' },
    { deviceId: STRANGER_DEVICE, userId: STRANGER },
  );
  return { ...command, changes: command.changes.map((change) => ({ ...change, id: target })) };
};

describe('access to the write path', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await seedAccount(db, OWNER);
    await seedAccount(db, STRANGER, { device: STRANGER_DEVICE });
    await db.admin('insert into auth.users (id) values ($1)', [NO_SETTINGS]);
  });
  afterAll(async () => db.close());

  it('lets the owner write its own row', async () => {
    expect(await send(db, owner, [settingsCommand(101, { theme: 'clay' })])).toMatchObject([
      { result: COMMAND_RESULT.Applied },
    ]);
    expect(await settingsRow(db, OWNER)).toMatchObject({ theme: 'clay' });
  });

  it('lets no signed-out caller and no caller without a subject write', async () => {
    const before = await settingsRow(db, OWNER);
    const batch = JSON.stringify([settingsCommand(102, { theme: 'steel' })]);
    for (const caller of [
      { role: CLIENT_ROLE.Anon, userId: null },
      { role: CLIENT_ROLE.Authenticated, userId: null },
    ]) {
      const failure = await db.commitAs(caller, SEND_SQL, [batch]).then(
        () => 'answered',
        (error: unknown) => sqlStateOf(error),
      );
      expect(failure).toBe(SQLSTATE.InsufficientPrivilege);
    }
    expect(await settingsRow(db, OWNER)).toEqual(before);
    expect(await logOf(db, OWNER)).toHaveLength(1);
  });

  it("refuses a stranger's change of another account's row alike whether the row exists or not", async () => {
    const before = await settingsRow(db, OWNER);
    const answers = [
      await send(db, stranger, [aimedAt(103, OWNER)]),
      await send(db, stranger, [aimedAt(104, NO_SETTINGS)]),
    ];
    expect(answers.map(([outcome]) => outcome?.refusalReason)).toEqual([
      SERVER_REFUSAL.InvalidPayload,
      SERVER_REFUSAL.InvalidPayload,
    ]);
    expect(await settingsRow(db, OWNER)).toEqual(before);
    expect(await settingsRow(db, NO_SETTINGS)).toBeUndefined();
    expect(await logOf(db, OWNER)).toHaveLength(1);
    expect(await logOf(db, STRANGER)).toEqual([
      { command_id: testUuid(103), refusal_reason: SERVER_REFUSAL.InvalidPayload },
      { command_id: testUuid(104), refusal_reason: SERVER_REFUSAL.InvalidPayload },
    ]);
  });

  it("treats a stranger's copy of the owner's command id as a command of its own", async () => {
    const copy = settingsCommand(
      101,
      { theme: 'steel' },
      { deviceId: STRANGER_DEVICE, userId: STRANGER },
    );
    expect(await send(db, stranger, [copy])).toMatchObject([
      { commandId: testUuid(101), result: COMMAND_RESULT.Applied, duplicate: false },
    ]);
    expect(await settingsRow(db, STRANGER)).toMatchObject({ theme: 'steel' });
    expect(await settingsRow(db, OWNER)).toMatchObject({ theme: 'clay' });
  });

  it('lets no client read or write the command log', async () => {
    for (const caller of [owner, stranger, { role: CLIENT_ROLE.Anon, userId: null }]) {
      for (const sql of [
        'select * from public.command_log',
        `insert into public.command_log (user_id, command_id, device_id, kind, source, client_ts, envelope)
         values (${sqlLiteral(OWNER)}, ${sqlLiteral(testUuid(199))}, ${sqlLiteral(TEST_ID.Device)}, 'k', 's', now(), '{}')`,
        'delete from public.command_log',
      ]) {
        const failure = await db.asClient(caller, sql).then(
          () => 'done',
          (error: unknown) => sqlStateOf(error),
        );
        expect(failure, sql).toBe(SQLSTATE.InsufficientPrivilege);
      }
    }
  });
});
