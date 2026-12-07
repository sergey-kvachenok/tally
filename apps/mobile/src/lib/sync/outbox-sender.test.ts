import {
  type Command,
  COMMAND_KIND,
  COMMAND_PRIORITY,
  REFUSAL_REASON,
} from '@tally/shared/commands';
import { COMMAND_RESULT, UI_EVENT_KIND } from '@tally/shared/model';
import { makeCommand, TEST_ID, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox, countPending, enqueueCommand, readOutboxBatch } from '../db/outbox';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { type CommandOutcome, createApplyCommandsTransport } from './apply-commands-transport';
import { OUTBOX_BATCH_SIZE } from './constants';
import { createOutboxSender, SENDER_FAILURE } from './outbox-sender';
import { createFakeServer, fakeInvoke } from './testing/fakes';

const command = (n: number, priority: 'normal' | 'low' = COMMAND_PRIORITY.Normal): Command =>
  makeCommand(
    COMMAND_KIND.DiscardWorkout,
    { workoutId: TEST_ID.Workout },
    { commandId: testUuid(n), clientTs: testIsoAt(n), priority },
  );

const refusedAs = (commandId: string, refusalReason: string): CommandOutcome => ({
  commandId,
  result: COMMAND_RESULT.Refused,
  refusalReason,
});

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
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 3, quarantined: 0 });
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

  it('quarantines a rule refusal: kept, marked, never resent, later commands go on', async () => {
    const { db, server, sender, refusedIds } = setup(2);
    server.answer = (c) =>
      c.commandId === testUuid(101)
        ? refusedAs(c.commandId, REFUSAL_REASON.WorkoutNotFound)
        : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 1, quarantined: 1 });
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 0, quarantined: 0 });
    expect(refusedIds()).toEqual([testUuid(101)]);
    expect(server.received).toHaveLength(2);
    expect(readOutboxBatch(db, 10)).toEqual([]);
    expect(countOutbox(db)).toEqual({ normal: 0, low: 0, quarantined: 1 });
    expect(db.all('select refusal_reason from outbox')[0]?.refusal_reason).toBe(
      REFUSAL_REASON.WorkoutNotFound,
    );
  });

  it.each([
    ['apply_failed', REFUSAL_REASON.ApplyFailed],
    ['a refusal without a reason', undefined],
  ])('%s is a server error: it and every later command stay queued in order', async (_, why) => {
    const { db, server, sender, refusedIds } = setup(3);
    server.answer = (c) =>
      c.commandId === testUuid(102)
        ? { commandId: c.commandId, result: COMMAND_RESULT.Refused, refusalReason: why }
        : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
    expect(await sender.flush()).toMatchObject({
      ok: false,
      failure: SENDER_FAILURE.ServerError,
      waiting: { attempts: 1, telemetry: false },
    });
    expect(readOutboxBatch(db, 10).map((e) => e.commandId)).toEqual([testUuid(102), testUuid(103)]);
    expect(refusedIds()).toEqual([]);
    server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Applied });
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 2, quarantined: 0 });
    expect(server.received.map((c) => c.commandId).slice(3)).toEqual([
      testUuid(102),
      testUuid(103),
    ]);
  });

  it('counts the failed sends of the waiting command only', async () => {
    const { db, server, sender } = setup(2);
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.ApplyFailed);
    await sender.flush();
    expect(await sender.flush()).toMatchObject({ ok: false, waiting: { attempts: 2 } });
    expect(readOutboxBatch(db, 10).map((e) => e.attempts)).toEqual([2, 0]);
  });

  it('drops a refused telemetry kind, but quarantines user data sent at low priority', async () => {
    const db = openMigratedNodeDb();
    const event = {
      eventId: testUuid(900),
      kind: UI_EVENT_KIND.Tap,
      screen: 'workout',
      element: 'done',
      occurredAt: testIsoAt(1),
    };
    const tap = makeCommand(COMMAND_KIND.LogUiEvent, event, { commandId: testUuid(1) });
    enqueueCommand(db, { ...tap, priority: COMMAND_PRIORITY.Low }, []);
    enqueueCommand(db, command(2, COMMAND_PRIORITY.Low), []);
    const server = createFakeServer();
    server.online = true;
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.InvalidPayload);
    const dropped: string[] = [];
    const sender = createOutboxSender({
      db,
      send: createApplyCommandsTransport(fakeInvoke(server)),
      onOutboxChanged: () => undefined,
      onDropped: (entry, reason) => dropped.push(`${entry.commandId} ${reason}`),
    });
    expect(await sender.flush()).toEqual({ ok: true, confirmed: 0, quarantined: 1 });
    expect(countOutbox(db)).toEqual({ normal: 0, low: 0, quarantined: 1 });
    expect(dropped).toEqual([`${testUuid(1)} ${REFUSAL_REASON.InvalidPayload}`]);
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

  it('keeps everything and counts an attempt of the head when the network is down', async () => {
    const { db, server, sender } = setup(2);
    server.online = false;
    expect(await sender.flush()).toMatchObject({ ok: false, failure: 'network' });
    expect(readOutboxBatch(db, 10).map((e) => e.attempts)).toEqual([1, 0]);
  });

  it('stops with a failure when the server leaves a command unanswered', async () => {
    const { db, server, sender } = setup(2);
    server.answer = (c) => ({
      commandId: c.commandId === testUuid(101) ? c.commandId : null,
      result: COMMAND_RESULT.Applied,
    });
    expect(await sender.flush()).toMatchObject({ ok: false, failure: SENDER_FAILURE.ServerError });
    expect(server.calls).toBe(1);
    expect(countPending(db).normal).toBe(1);
  });

  it('keeps a command the caller will resend, and the ones after it, and stops', async () => {
    const { db, server, sender, refusedIds } = setup(2, (o) => o.commandId === testUuid(101));
    server.answer = (c) => refusedAs(c.commandId, REFUSAL_REASON.DeviceNotRegistered);
    expect(await sender.flush()).toMatchObject({ ok: false, failure: SENDER_FAILURE.Resend });
    expect(server.calls).toBe(1);
    expect(readOutboxBatch(db, 10).map((e) => e.commandId)).toEqual([testUuid(101), testUuid(102)]);
    expect(refusedIds()).toEqual([]);
  });

  it('joins a flush requested while one is running', async () => {
    const { server, sender } = setup(1);
    const [a, b] = await Promise.all([sender.flush(), sender.flush()]);
    expect(a).toBe(b);
    expect(server.calls).toBe(1);
  });
});
