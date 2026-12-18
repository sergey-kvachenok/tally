import { type Command, COMMAND_KIND, toSentCommand } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { makeCommand, testIsoAt, testUuid } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countPending, enqueueCommand } from '../db/outbox';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { type SendCommands, TRANSPORT_FAILURE } from './apply-commands-transport';
import { OUTBOX_BATCH_BODY_BYTES, OUTBOX_BATCH_SIZE } from './constants';
import { utf8Length } from './outbox-batch';
import { createOutboxSender } from './outbox-sender';

const command = (n: number): Command =>
  makeCommand(
    COMMAND_KIND.UpdateSettings,
    { restTimerEnabled: false },
    { commandId: testUuid(n), clientTs: testIsoAt(n) },
  );

describe('batch size', () => {
  const ok: SendCommands = (commands) =>
    Promise.resolve({
      ok: true,
      outcomes: commands.map((c, index) => ({
        index,
        commandId: c.commandId,
        result: COMMAND_RESULT.Applied,
        refusalReason: null,
        duplicate: false,
      })),
    });
  /**
   * Fifty envelopes of about 60 KB each. No command of the vocabulary is that big yet, so the
   * stored envelope carries padding the sender passes through unread.
   */
  const fillWithLarge = (db: ReturnType<typeof openMigratedNodeDb>) => {
    const padding = 'x'.repeat(60_000);
    for (let n = 0; n < OUTBOX_BATCH_SIZE; n += 1) {
      const command = makeCommand(
        COMMAND_KIND.UpdateSettings,
        { restTimerEnabled: false, padding } as never,
        { commandId: testUuid(8000 + n), clientTs: testIsoAt(n) },
      );
      enqueueCommand(db, toSentCommand(command, []));
    }
  };

  it('counts UTF-8 bytes', () => {
    expect(utf8Length('aЖ💪€')).toBe(1 + 2 + 4 + 3);
  });

  it('fifty small commands go in one request', async () => {
    const db = openMigratedNodeDb();
    for (let n = 0; n < OUTBOX_BATCH_SIZE; n += 1)
      enqueueCommand(db, toSentCommand(command(n), []));
    const sizes: number[] = [];
    const send: SendCommands = (commands) => {
      sizes.push(commands.length);
      return ok(commands);
    };
    await createOutboxSender({ db, send, onOutboxChanged: () => undefined }).flush();
    expect(sizes).toEqual([OUTBOX_BATCH_SIZE]);
  });

  it('the largest envelopes go in several requests, each under the batch body cap', async () => {
    const db = openMigratedNodeDb();
    fillWithLarge(db);
    const bodies: number[] = [];
    const send: SendCommands = (commands) => {
      bodies.push(utf8Length(JSON.stringify({ commands })));
      return ok(commands);
    };
    const result = await createOutboxSender({ db, send, onOutboxChanged: () => undefined }).flush();
    expect(result).toEqual({ ok: true, confirmed: OUTBOX_BATCH_SIZE, refused: 0 });
    expect(bodies.length).toBeGreaterThan(1);
    for (const bytes of bodies) expect(bytes).toBeLessThanOrEqual(OUTBOX_BATCH_BODY_BYTES);
  });

  it('a batch the server cannot take is halved, down to one command, until it goes', async () => {
    const db = openMigratedNodeDb();
    fillWithLarge(db);
    const sizes: number[] = [];
    const send: SendCommands = (commands) => {
      sizes.push(commands.length);
      return commands.length > 1
        ? Promise.resolve({
            ok: false,
            failure: TRANSPORT_FAILURE.Rejected,
            detail: 'payload too large',
            status: 413,
          })
        : ok(commands);
    };
    const sender = createOutboxSender({ db, send, onOutboxChanged: () => undefined });
    let flushes = 0;
    while (countPending(db) > 0 && flushes < 300) {
      await sender.flush();
      flushes += 1;
    }
    expect(countPending(db)).toBe(0);
    expect(sizes.filter((n) => n > 1).length).toBeLessThan(flushes);
    expect(sizes.at(-1)).toBe(1);
  });
});
