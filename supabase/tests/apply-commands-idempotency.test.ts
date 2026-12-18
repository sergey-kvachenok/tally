import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import { callerOf, logOf, seedAccount, send, settingsCommand, settingsRow } from './write-path';

// Acceptance 2b: a command sent twice, its id with another payload, and a batch whose answer was
// lost and is sent again (decisions/commands.md, "Idempotency"; decisions/offline.md, "Server
// dispatcher"). Every send commits before the next one starts. An id a concurrent batch logged:
// the races on a real PostgreSQL (supabase/races).

const owner = callerOf(TEST_ID.User);

describe('apply_commands and the command log', () => {
  let db: SchemaDb;
  beforeAll(async () => {
    db = await SchemaDb.create();
    await seedAccount(db, TEST_ID.User);
  });
  afterAll(async () => db.close());

  it('applies a command once; sent again it answers from the log and writes nothing', async () => {
    const first = settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) });
    expect(await send(db, owner, [first])).toEqual([
      {
        index: 0,
        commandId: testUuid(101),
        result: COMMAND_RESULT.Applied,
        refusalReason: null,
        duplicate: false,
      },
    ]);
    const after = await settingsRow(db, TEST_ID.User);
    expect(after?.theme).toBe('night');
    expect(await send(db, owner, [first])).toEqual([
      {
        index: 0,
        commandId: testUuid(101),
        result: COMMAND_RESULT.Applied,
        refusalReason: null,
        duplicate: true,
      },
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toEqual(after);
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(101), refusal_reason: null },
    ]);
  });

  it('answers a replay with other or malformed changes from the log: changes are never compared', async () => {
    const first = settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) });
    const before = await settingsRow(db, TEST_ID.User);
    for (const changes of [[], {}, 'none']) {
      const [outcome] = await send(db, owner, [{ ...first, changes }]);
      expect(outcome).toMatchObject({ result: COMMAND_RESULT.Applied, duplicate: true });
    }
    expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
    expect(await logOf(db, TEST_ID.User)).toHaveLength(1);
  });

  it('refuses its id with another payload, unlogged, and stops the batch there', async () => {
    const reused = settingsCommand(101, { theme: 'clay' }, { clientTs: testIsoAt(2) });
    const next = settingsCommand(102, { theme: 'steel' }, { clientTs: testIsoAt(3) });
    const before = await settingsRow(db, TEST_ID.User);
    expect(await send(db, owner, [reused, next])).toEqual([
      {
        index: 0,
        commandId: testUuid(101),
        result: COMMAND_RESULT.Refused,
        refusalReason: SERVER_REFUSAL.CommandIdReused,
        duplicate: false,
      },
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toEqual(before);
    expect(await logOf(db, TEST_ID.User)).toHaveLength(1);
  });

  it('gives a batch whose answer was lost, sent again, the rows of one application', async () => {
    const batch = [
      settingsCommand(103, { weightUnit: 'lb' }, { clientTs: testIsoAt(4) }),
      settingsCommand(104, { defaultRestSec: 120 }, { clientTs: testIsoAt(5) }),
    ];
    await send(db, owner, batch);
    const once = await settingsRow(db, TEST_ID.User);
    expect(once).toMatchObject({ weight_unit: 'lb', default_rest_sec: 120 });
    const log = await logOf(db, TEST_ID.User);
    expect(log).toEqual(
      expect.arrayContaining([
        { command_id: testUuid(103), refusal_reason: null },
        { command_id: testUuid(104), refusal_reason: null },
      ]),
    );
    const again = await send(db, owner, batch);
    expect(again.map((outcome) => [outcome.commandId, outcome.result, outcome.duplicate])).toEqual([
      [testUuid(103), COMMAND_RESULT.Applied, true],
      [testUuid(104), COMMAND_RESULT.Applied, true],
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toEqual(once);
    expect(await logOf(db, TEST_ID.User)).toEqual(log);
  });

  it('answers the id as it was sent and finds the command by the uuid it names', async () => {
    const upper = settingsCommand(105, { distanceUnit: 'mi' }, { clientTs: testIsoAt(6) });
    const shouted = { ...upper, commandId: upper.commandId.toUpperCase() };
    const [first] = await send(db, owner, [shouted]);
    expect(first).toMatchObject({ commandId: shouted.commandId, duplicate: false });
    const [again] = await send(db, owner, [upper]);
    expect(again).toMatchObject({ commandId: upper.commandId, duplicate: true });
  });

  it('tells a payload left out from a null one: the second is another command under the same id', async () => {
    const noPayload = Object.fromEntries(
      Object.entries(settingsCommand(106, { theme: 'night' }, { clientTs: testIsoAt(7) })).filter(
        ([key]) => key !== 'payload',
      ),
    );
    expect(await send(db, owner, [noPayload])).toMatchObject([
      { refusalReason: SERVER_REFUSAL.InvalidPayload, duplicate: false },
    ]);
    expect(await send(db, owner, [noPayload])).toMatchObject([
      { refusalReason: SERVER_REFUSAL.InvalidPayload, duplicate: true },
    ]);
    expect(await send(db, owner, [{ ...noPayload, payload: null }])).toMatchObject([
      { refusalReason: SERVER_REFUSAL.CommandIdReused, duplicate: false },
    ]);
  });
});
