// The envelope checks of cmd_apply_one (0021): clientTs read like the shared schema, the
// stored size cap, and the sending device. Each refusal is answered without a log row.
import {
  COMMAND_KIND,
  type Command,
  MAX_ENVELOPE_BYTES,
  REFUSAL_REASON,
} from '@tally/shared/commands';
import { TEST_ID, makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { at } from './command-pair';
import { insertDevice } from './fixtures';
import { SchemaDb } from './harness';

const A = TEST_ID.User;
const B = TEST_ID.OtherUser;
const B_DEVICE = testUuid(5);
/** Bytes over the envelope cap (cmd_max_envelope_bytes). */
const OVERSIZE = MAX_ENVELOPE_BYTES + 1;

let db: SchemaDb;
beforeAll(async () => {
  db = await SchemaDb.create();
  for (const user of [A, B]) await db.createUser(user);
  await insertDevice(db, A, TEST_ID.Device);
  await insertDevice(db, B, B_DEVICE);
});
afterAll(() => db.close());

const logged = async (commandId: string): Promise<number> => {
  const rows = await db.admin<{ n: number }>(
    'select count(*)::int as n from public.command_log where command_id = $1',
    [commandId],
  );
  return rows[0]?.n ?? 0;
};

const settings = (n: number): Command =>
  makeCommand(COMMAND_KIND.UpdateSettings, { soundEnabled: false }, at(n));

const uiEvent = (n: number, deviceId: string): Command =>
  makeCommand(
    COMMAND_KIND.LogUiEvent,
    {
      eventId: testUuid(n + 1000),
      kind: 'screen_view',
      screen: 'today',
      element: null,
      occurredAt: testIsoAt(n),
    },
    { ...at(n), deviceId },
  );

describe('cmd_apply_one: clientTs', () => {
  it.each([
    ['infinity', 'infinity'],
    ['-infinity', '-infinity'],
    ['a date without time', '2026-01-05'],
    ['an offset other than Z (the shared schema refuses it)', '2026-01-05T10:00:00+02:00'],
    ['no seconds', '2026-01-05T10:00Z'],
  ])('refuses %s as invalid_payload, unlogged', async (_, clientTs) => {
    const command = { ...settings(100), clientTs };
    const { results } = await db.applyCommands(A, [command]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.InvalidPayload);
    expect(await logged(testUuid(100))).toBe(0);
  });

  it('accepts what the shared schema accepts, any fraction', async () => {
    const command = { ...settings(101), clientTs: '2026-01-05T10:00:00.123456Z' };
    const { results } = await db.applyCommands(A, [command]);
    expect(results[0]?.result).toBe('applied');
  });
});

describe('cmd_apply_one: envelope size', () => {
  it('refuses an envelope over the cap as invalid_payload before any work', async () => {
    const command = { ...settings(110), padding: 'x'.repeat(OVERSIZE) };
    const { results } = await db.applyCommands(A, [command]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.InvalidPayload);
    expect(await logged(testUuid(110))).toBe(0);
  });
});

describe('cmd_apply_one: the sending device', () => {
  it("another account's device id is device_not_registered for every kind, unlogged", async () => {
    const { results } = await db.applyCommands(A, [uiEvent(120, B_DEVICE)]);
    expect(results[0]?.refusalReason).toBe(REFUSAL_REASON.DeviceNotRegistered);
    expect(await logged(testUuid(120))).toBe(0);
    const events = await db.admin('select id from public.ui_events where device_id = $1', [
      B_DEVICE,
    ]);
    expect(events).toEqual([]);
  });

  it('the same command applies once its device is registered', async () => {
    const device = testUuid(9);
    const { results: before } = await db.applyCommands(A, [uiEvent(121, device)]);
    await insertDevice(db, A, device);
    const { results: after } = await db.applyCommands(A, [uiEvent(121, device)]);
    expect(before[0]?.refusalReason).toBe(REFUSAL_REASON.DeviceNotRegistered);
    expect(after[0]).toEqual({ commandId: testUuid(121), result: 'applied' });
  });
});
