import { COMMAND_RESULT, SERVER_REFUSAL } from '@tally/shared/commands';
import { TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SchemaDb } from './harness';
import { callerOf, logOf, seedAccount, send, settingsCommand, settingsRow } from './write-path';

// Acceptance 2b: the order of a batch and where it stops (decisions/offline.md, "Server
// dispatcher"). Commands run in clientTs order, then position; the first command not applied
// stops the batch, and the commands before it stay applied.

const owner = callerOf(TEST_ID.User);
const refused = (index: number, commandId: string | null, reason: string, duplicate = false) => ({
  index,
  commandId,
  result: COMMAND_RESULT.Refused,
  refusalReason: reason,
  duplicate,
});
const applied = (index: number, commandId: string, duplicate = false) => ({
  index,
  commandId,
  result: COMMAND_RESULT.Applied,
  refusalReason: null,
  duplicate,
});

describe('a batch', () => {
  let db: SchemaDb;
  beforeEach(async () => {
    db = await SchemaDb.create();
    await seedAccount(db, TEST_ID.User);
  });
  afterEach(async () => db.close());

  it('runs out of order by clientTs and stops at a rule refusal, the commands before it kept', async () => {
    const late = settingsCommand(103, { theme: 'steel' }, { clientTs: testIsoAt(3) });
    const early = settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) });
    const middle = settingsCommand(102, { weightUnit: 'lb' }, { clientTs: testIsoAt(2) });
    const badMiddle = {
      ...middle,
      changes: middle.changes.map((change) => ({ ...change, patch: { locale: 'de' } })),
    };
    expect(await send(db, owner, [late, early, badMiddle])).toEqual([
      applied(1, testUuid(101)),
      refused(2, testUuid(102), SERVER_REFUSAL.InvalidPayload),
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'night',
      weight_unit: 'kg',
    });
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(101), refusal_reason: null },
      { command_id: testUuid(102), refusal_reason: SERVER_REFUSAL.InvalidPayload },
    ]);
    // Sent again: the logged refusal keeps its reason and still stops the batch.
    expect(await send(db, owner, [late, early, badMiddle])).toEqual([
      applied(1, testUuid(101), true),
      refused(2, testUuid(102), SERVER_REFUSAL.InvalidPayload, true),
    ]);
    // «Повторить» sends the refused command under a new id: it is evaluated anew.
    const retried = settingsCommand(104, { weightUnit: 'lb' }, { clientTs: testIsoAt(2) });
    expect(await send(db, owner, [late, early, retried])).toEqual([
      applied(1, testUuid(101), true),
      applied(2, testUuid(104)),
      applied(0, testUuid(103)),
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({
      theme: 'steel',
      weight_unit: 'lb',
    });
  });

  it('refuses a malformed command where the order reaches it, after the valid prefix', async () => {
    const late = {
      ...settingsCommand(103, { theme: 'steel' }, { clientTs: testIsoAt(3) }),
      changes: {},
    };
    const early = settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) });
    const middle = {
      ...settingsCommand(102, { theme: 'clay' }, { clientTs: testIsoAt(2) }),
      changes: {},
    };
    expect(await send(db, owner, [late, early, middle])).toEqual([
      applied(1, testUuid(101)),
      refused(2, testUuid(102), SERVER_REFUSAL.InvalidPayload),
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'night' });
    expect(await logOf(db, TEST_ID.User)).toEqual([
      { command_id: testUuid(101), refusal_reason: null },
      { command_id: testUuid(102), refusal_reason: SERVER_REFUSAL.InvalidPayload },
    ]);
  });

  it('breaks a clientTs tie by position, not by command id', async () => {
    const first = settingsCommand(900, { theme: 'clay' }, { clientTs: testIsoAt(1) });
    const second = settingsCommand(100, { theme: 'night' }, { clientTs: testIsoAt(1) });
    expect(await send(db, owner, [first, second])).toEqual([
      applied(0, testUuid(900)),
      applied(1, testUuid(100)),
    ]);
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'night' });
  });

  it('refuses a command it cannot order first, unlogged, before anything applies', async () => {
    const valid = settingsCommand(101, { theme: 'night' }, { clientTs: testIsoAt(1) });
    const rounding = settingsCommand(102, { theme: 'clay' }, { clientTs: testIsoAt(2) });
    for (const [unordered, answeredId] of [
      [{ ...rounding, clientTs: '2026-01-05T10:00:02.0000001Z' }, testUuid(102)],
      [{ ...rounding, clientTs: '2026-01-05T24:00:00.000Z' }, testUuid(102)],
      [{ ...rounding, clientTs: 5 }, testUuid(102)],
      [{ ...rounding, commandId: 102, clientTs: 5 }, null],
      ['not a command', null],
      [null, null],
    ] as const) {
      expect(await send(db, owner, [valid, unordered])).toEqual([
        refused(1, answeredId, SERVER_REFUSAL.InvalidPayload),
      ]);
    }
    expect(await settingsRow(db, TEST_ID.User)).toMatchObject({ theme: 'chalk' });
    expect(await logOf(db, TEST_ID.User)).toEqual([]);
  });
});
