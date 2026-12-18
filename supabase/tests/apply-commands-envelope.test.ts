import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TEST_ID, TEST_NOW, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SchemaDb, SQLSTATE, sqlStateOf } from './harness';
import {
  callerOf,
  logOf,
  ROUNDING_CLIENT_TS,
  seedAccount,
  send,
  SEND_SQL,
  settingsCommand,
  settingsRow,
} from './write-path';

// Acceptance 2b: what a sent command must be (decisions/offline.md, "Devices", "Refusal
// mapping"; decisions/commands.md, "Envelope"). A command the log cannot hold, or from a device
// the caller has not registered, is refused unlogged; a value of the wrong JSON type is refused,
// never converted; the size cap counts the canonical bytes of the whole command.

const owner = callerOf(TEST_ID.User);
const STRANGER_DEVICE = testUuid(250);
const MULTIBYTE = 'ж';
const outcomeOf = async (db: SchemaDb, command: unknown) => (await send(db, owner, [command]))[0];
const withPatch = (patch: Record<string, unknown>) => {
  const command = settingsCommand(110, { theme: 'night' }, { clientTs: testIsoAt(1) });
  return { ...command, changes: command.changes.map((change) => ({ ...change, patch })) };
};
/** The canonical bytes of a command, as the server measures them. */
const canonicalBytes = async (db: SchemaDb, command: unknown): Promise<number> =>
  Number(
    (await db.admin('select octet_length($1::jsonb::text) as bytes', [JSON.stringify(command)]))[0]
      ?.bytes,
  );
/** Pads `text` of `command` so its canonical text is exactly `bytes` long. */
const paddedTo = async (
  db: SchemaDb,
  bytes: number,
  build: (padding: string) => unknown,
): Promise<unknown> => {
  const base = await canonicalBytes(db, build(''));
  const missing = bytes - base;
  const padding = MULTIBYTE.repeat(Math.floor(missing / 2)) + 'x'.repeat(missing % 2);
  const command = build(padding);
  expect(await canonicalBytes(db, command)).toBe(bytes);
  return command;
};

describe('a sent command', () => {
  let db: SchemaDb;
  let cap: number;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await seedAccount(db, TEST_ID.User);
    await seedAccount(db, TEST_ID.OtherUser, { device: STRANGER_DEVICE });
    cap = Number((await db.admin('select public.cmd_max_envelope_bytes() as cap'))[0]?.cap);
  });
  afterEach(async () => db.close());

  it('from a device the caller has not registered is refused unlogged', async () => {
    for (const deviceId of [testUuid(251), STRANGER_DEVICE]) {
      const command = settingsCommand(111, { theme: 'night' }, { deviceId });
      expect(await outcomeOf(db, command)).toMatchObject({
        commandId: testUuid(111),
        refusalReason: SERVER_REFUSAL.DeviceNotRegistered,
      });
    }
    expect(await logOf(db, TEST_ID.User)).toEqual([]);
  });

  it('of exactly the cap is taken; one byte more is refused unlogged', async () => {
    const inPayload = (padding: string) => ({
      ...settingsCommand(112, { theme: 'night' }),
      payload: { theme: 'night', padding },
    });
    expect(await outcomeOf(db, await paddedTo(db, cap, inPayload))).toMatchObject({
      result: COMMAND_RESULT.Applied,
    });
    const over = await paddedTo(db, cap + 1, (padding) => ({
      ...inPayload(padding),
      commandId: testUuid(113),
    }));
    expect(await outcomeOf(db, over)).toMatchObject({
      commandId: null,
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(112), refusal_reason: null },
    ]);
  });

  it('counts its row changes in the cap: at the cap a bad change is logged, above it not', async () => {
    const inChanges = (n: number) => (padding: string) => ({
      ...withPatch({ locale: padding }),
      commandId: testUuid(n),
    });
    expect(await outcomeOf(db, await paddedTo(db, cap, inChanges(114)))).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await outcomeOf(db, await paddedTo(db, cap + 1, inChanges(115)))).toMatchObject({
      commandId: null,
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(114), refusal_reason: SERVER_REFUSAL.InvalidPayload },
    ]);
  });

  it('whose fields the log cannot hold is refused unlogged, its id answered when it was one', async () => {
    const command = settingsCommand(116, { theme: 'night' });
    expect(await outcomeOf(db, { ...command, commandId: 116 })).toMatchObject({
      commandId: null,
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await outcomeOf(db, { ...command, commandId: 'not-a-uuid' })).toMatchObject({
      commandId: 'not-a-uuid',
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    for (const broken of [{ kind: 5 }, { source: null }, { deviceId: 'phone' }]) {
      expect(await outcomeOf(db, { ...command, ...broken })).toMatchObject({
        commandId: testUuid(116),
        refusalReason: SERVER_REFUSAL.InvalidPayload,
      });
    }
    expect(await logOf(db, TEST_ID.User)).toEqual([]);
  });

  it('with an unknown key or a malformed payload is refused and logged; an unknown kind is audit data', async () => {
    const command = settingsCommand(117, { theme: 'night' });
    expect(await outcomeOf(db, { ...command, note: 'x' })).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    const otherPayload = { ...settingsCommand(118, { theme: 'night' }), payload: [] };
    expect(await outcomeOf(db, otherPayload)).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    const unknownKind = {
      ...settingsCommand(119, { theme: 'clay' }),
      kind: 'NotAKind',
      source: 'radio',
    };
    expect(await outcomeOf(db, unknownKind)).toMatchObject({ result: COMMAND_RESULT.Applied });
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(117), refusal_reason: SERVER_REFUSAL.InvalidPayload },
      { command_id: testUuid(118), refusal_reason: SERVER_REFUSAL.InvalidPayload },
      { command_id: testUuid(119), refusal_reason: null },
    ]);
  });

  it.each([
    ['a number for text', { theme: 5 }],
    ['a string for an integer', { defaultRestSec: '90' }],
    ['a fraction for an integer', { defaultRestSec: 5.5 }],
    ['an integer beyond 32 bits', { defaultRestSec: 2_147_483_648 }],
    ['a word for a boolean', { restTimerEnabled: 'yes' }],
    ['a number for a boolean', { restTimerEnabled: 1 }],
    ['null for a field that has none', { theme: null }],
    ['a key the row has not', { vibration: true }],
    ['a value outside the domain', { locale: 'de' }],
    ["another account's owner", { userId: TEST_ID.OtherUser }],
  ])('patching %s is refused, never converted', async (_case, patch) => {
    const before = await settingsRow(db, TEST_ID.User);
    expect(await outcomeOf(db, withPatch(patch))).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
  });

  it.each([
    ['a fraction for an integer', { defaultRestSec: 5.5 }],
    ['a value its check refuses', { defaultRestSec: 3 }],
  ])(
    'patching %s, then a valid value of the same field, is refused, writing nothing',
    async (_case, bad) => {
      const command = withPatch(bad);
      const [change] = command.changes;
      const later = { ...change, patch: { defaultRestSec: 60 } };
      const before = await settingsRow(db, TEST_ID.User);
      expect(await outcomeOf(db, { ...command, changes: [change, later] })).toMatchObject({
        refusalReason: SERVER_REFUSAL.InvalidPayload,
      });
      expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
    },
  );

  it('patching writes the fields sent only; the clocks sent are ignored', async () => {
    const SERVER_WRITTEN = ['theme', 'client_ts', 'updated_at', 'version'];
    const untouched = (row: Record<string, unknown> | undefined) =>
      Object.fromEntries(
        Object.entries(row ?? {}).filter(([column]) => !SERVER_WRITTEN.includes(column)),
      );
    const before = await settingsRow(db, TEST_ID.User);
    const patch = { theme: 'night', clientTs: testIsoAt(-100), updatedAt: testIsoAt(-100) };
    expect(await outcomeOf(db, withPatch(patch))).toMatchObject({ result: COMMAND_RESULT.Applied });
    const after = await settingsRow(db, TEST_ID.User);
    expect([after?.theme, (after?.client_ts as Date).toISOString()]).toEqual([
      'night',
      testIsoAt(1),
    ]);
    expect(untouched(after)).toEqual(untouched(before));
  });

  it('keeps the clock of a newer row when an older command writes its fields', async () => {
    await db.admin('update public.user_settings set client_ts = $1 where user_id = $2', [
      testIsoAt(100),
      TEST_ID.User,
    ]);
    const older = settingsCommand(120, { theme: 'night' }, { clientTs: testIsoAt(50) });
    expect(await outcomeOf(db, older)).toMatchObject({ result: COMMAND_RESULT.Applied });
    const row = await settingsRow(db, TEST_ID.User);
    expect([row?.theme, (row?.client_ts as Date).toISOString()]).toEqual(['night', testIsoAt(100)]);
  });

  it("refuses a change whose clientTs is not exactly the command's", async () => {
    const command = settingsCommand(121, { theme: 'night' }, { clientTs: TEST_NOW });
    const rounding = {
      ...command,
      changes: command.changes.map((change) => ({
        ...change,
        clientTs: ROUNDING_CLIENT_TS,
      })),
    };
    expect(await outcomeOf(db, rounding)).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
  });

  it('refuses a call that carries no array of commands, writing nothing', async () => {
    for (const commands of [null, { commands: [] }, 'x']) {
      const failure = await db
        .commitAs(owner, SEND_SQL, [commands === null ? null : JSON.stringify(commands)])
        .then(
          () => 'answered',
          (error: unknown) => sqlStateOf(error),
        );
      expect(failure).toBe(SQLSTATE.InvalidParameterValue);
    }
    expect(await send(db, owner, [])).toEqual([]);
  });

  it('orders a command by its raw clientTs alone, spelled exactly before any cast', async () => {
    const command = settingsCommand(122, { theme: 'night' });
    const sortKey = async (sent: unknown) =>
      (await db.admin('select public.cmd_sort_key($1::jsonb) as at', [JSON.stringify(sent)]))[0]
        ?.at;
    expect(await sortKey({ ...command, kind: 5, payload: 'x', changes: 7 })).toEqual(
      new Date(TEST_NOW),
    );
    expect(await sortKey({ ...command, clientTs: ROUNDING_CLIENT_TS })).toBeNull();
  });

  it.each([
    ['an update that also carries a row', 124, { row: { theme: 'clay' } }],
    ['an operation no form has', 125, { op: 'merge' }],
    ['an operation that is not a string', 126, { op: 5 }],
  ])('refuses a row change of %s', async (_case, n, change) => {
    const command = settingsCommand(n, { theme: 'night' });
    const before = await settingsRow(db, TEST_ID.User);
    const changed = {
      ...command,
      changes: command.changes.map((original) => ({ ...original, ...change })),
    };
    expect(await outcomeOf(db, changed)).toMatchObject({
      refusalReason: SERVER_REFUSAL.InvalidPayload,
    });
    expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
  });
});
