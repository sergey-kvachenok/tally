import {
  type Command,
  COMMAND_KIND,
  COMMAND_PRIORITY,
  MAX_BATCH_BODY_BYTES,
  MAX_ENVELOPE_BYTES,
} from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { makeCommand, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending, enqueueCommand, readOutboxBatch } from '../db/outbox';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { createApplyCommandsTransport, type CommandOutcome } from './apply-commands-transport';
import { OUTBOX_BATCH_SIZE } from './constants';
import { createOutboxSender, SENDER_FAILURE } from './outbox-sender';
import { createFakeServer, fakeInvoke } from './testing/fakes';

const command = (n: number, priority: 'normal' | 'low' = COMMAND_PRIORITY.Normal): Command =>
  makeCommand(
    COMMAND_KIND.DiscardWorkout,
    { workoutId: TEST_ID.Workout },
    { commandId: testUuid(n), clientTs: testIsoAt(n), priority },
  );

const setup = (count: number, shouldResend: (o: CommandOutcome) => boolean = () => false) => {
  const db = openMigratedNodeDb();
  for (let n = 1; n <= count; n += 1) enqueueCommand(db, command(100 + n), []);
  const server = createFakeServer();
  server.online = true;
  let changes = 0;
  const sender = createOutboxSender({
    db,
    send: createApplyCommandsTransport(fakeInvoke(server)),
    onOutboxChanged: () => (changes += 1),
    shouldResend,
  });
  const refusedIds = () =>
    db
      .all('select command_id from outbox where refusal_reason is not null')
      .map((r) => r.command_id);
  return { db, server, sender, refusedIds, changes: () => changes };
};

describe('outbox sender', () => {
  it('removes confirmed commands and reports the outbox change', async () => {
    const { db, sender, changes } = setup(3);
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 3, refused: 0 });
    expect(countPending(db)).toEqual({ normal: 0, low: 0 });
    expect(changes()).toBe(1);
  });

  it('sends in send order and in batches of OUTBOX_BATCH_SIZE', async () => {
    const { db, server, sender } = setup(OUTBOX_BATCH_SIZE + 5);
    enqueueCommand(db, command(1, COMMAND_PRIORITY.Low), []);
    await sender.flush();
    expect(server.calls).toBe(2);
    expect(server.received.at(-1)?.commandId).toBe(testUuid(1));
    expect(server.received[0]?.commandId).toBe(testUuid(101));
  });

  it('marks a refused command and never sends it again', async () => {
    const { db, server, sender, refusedIds } = setup(2);
    server.answer = (c) =>
      c.commandId === testUuid(101)
        ? {
            commandId: c.commandId,
            result: COMMAND_RESULT.Refused,
            refusalReason: 'workout_not_found',
          }
        : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 1, refused: 1 });
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 0, refused: 0 });
    expect(refusedIds()).toEqual([testUuid(101)]);
    expect(server.received).toHaveLength(2);
    expect(readOutboxBatch(db, 10)).toEqual([]);
    expect(db.all('select refusal_reason from outbox')[0]?.refusal_reason).toBe(
      'workout_not_found',
    );
  });

  it('treats an applied duplicate as confirmed', async () => {
    const { db, server, sender } = setup(1);
    server.answer = (c) => ({
      commandId: c.commandId,
      result: COMMAND_RESULT.Applied,
      duplicate: true,
    });
    await sender.flush();
    expect(countPending(db).normal).toBe(0);
  });

  it('keeps everything and counts an attempt when the network is down', async () => {
    const { db, server, sender } = setup(2);
    server.online = false;
    expect(await sender.flush()).toMatchObject({ ok: false, failure: 'network' });
    expect(readOutboxBatch(db, 10).map((e) => e.attempts)).toEqual([1, 1]);
  });

  it('stops with a failure when the server leaves a command unanswered', async () => {
    const { db, server, sender } = setup(2);
    server.answer = (c) => ({
      commandId: c.commandId === testUuid(101) ? c.commandId : null,
      result: COMMAND_RESULT.Applied,
    });
    expect(await sender.flush()).toMatchObject({ ok: false, failure: SENDER_FAILURE.Incomplete });
    expect(server.calls).toBe(1);
    expect(countPending(db).normal).toBe(1);
  });

  it('keeps a refused command the caller will resend and stops the flush', async () => {
    const { db, server, sender, refusedIds } = setup(2, (o) => o.commandId === testUuid(101));
    server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Refused });
    expect(await sender.flush()).toMatchObject({ ok: false, failure: SENDER_FAILURE.Resend });
    expect(server.calls).toBe(1);
    expect(readOutboxBatch(db, 10).map((e) => e.commandId)).toEqual([testUuid(101)]);
    expect(refusedIds()).toEqual([testUuid(102)]);
  });

  it('joins a flush requested while one is running', async () => {
    const { server, sender } = setup(1);
    const [a, b] = await Promise.all([sender.flush(), sender.flush()]);
    expect(a).toBe(b);
    expect(server.calls).toBe(1);
  });
});

describe('batch size', () => {
  it('a full batch of the largest envelopes fits the request body cap', () => {
    // Each envelope (compact JSON, never longer than its jsonb text) plus its comma, and the
    // request object around the array.
    const OBJECT_OVERHEAD_BYTES = 64;
    expect(
      OUTBOX_BATCH_SIZE * (MAX_ENVELOPE_BYTES + 1) + OBJECT_OVERHEAD_BYTES,
    ).toBeLessThanOrEqual(MAX_BATCH_BODY_BYTES);
  });
});
