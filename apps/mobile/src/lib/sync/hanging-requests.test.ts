import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { makeCommand, makeSet, TEST_ID } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { countOutbox, enqueueCommand, markOutboxRefused } from '../db/outbox';
import { SYNC_META_KEY, writeSyncMeta } from '../db/sync-meta';
import { seedChanges } from '../db/testing/seed';
import { writeRowChanges } from '../db/write-row-changes';
import { refreshPending } from '../store/store-writes';
import { TOAST_KIND } from '../store/toast-store';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createEngineHarness } from './testing/engine-harness';
import { settle } from './testing/fakes';
import { DEAD_LINK, type DeadLink, hangingClient } from './testing/hanging-client';

// The network dies mid-request: no answer at all, or headers and then a body that never ends.
// Every request times out, body included (request-timeout.ts), so a discard ends with
// nothing changed, a pull fails, and a flush fails like any network failure: the queue keeps
// retrying and reaches the "retrying" state.

const toggleSound = (soundEnabled: boolean) => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled },
});

/** The engine over a client on a dead link; returns it and its request timeouts. */
const deadLink = (link: DeadLink) => {
  const client = hangingClient(link);
  const harness = createEngineHarness({ gateway: client.gateway });
  writeSyncMeta(harness.h.db, SYNC_META_KEY.DeviceRegisteredFor, TEST_ID.User);
  return { ...harness, timeouts: client.timers, sent: client.sent };
};

/** Lets the pending request start, makes it time out, and waits for `run` to settle. */
const timeOut = async <T>(link: ReturnType<typeof deadLink>, run: Promise<T>): Promise<T> => {
  await settle();
  link.timeouts.runNext();
  return run;
};

describe.each(Object.values(DEAD_LINK))('requests on a dead link: %s', (kind) => {
  it('a discard ends with nothing changed; a Retry works again afterwards', async () => {
    const link = deadLink(kind);
    const { db } = link.h;
    writeRowChanges(db, seedChanges({ sets: [makeSet()] }));
    const edit = makeCommand(COMMAND_KIND.EditSet, {
      setId: TEST_ID.Set,
      workoutExerciseId: TEST_ID.Card,
      weightKg: 60,
    });
    enqueueCommand(db, edit, [{ table: 'sets', id: TEST_ID.Set }]);
    markOutboxRefused(db, edit.commandId, REFUSAL_REASON.SetNotFound);
    refreshPending(link.h.store, db);
    await timeOut(link, link.engine.discardUnsaved());
    expect(db.all('select id from sets')).toEqual([{ id: TEST_ID.Set }]);
    expect(countOutbox(db).quarantined).toBe(1);
    expect(link.h.toasts.getState().current).toMatchObject({ kind: TOAST_KIND.Info });
    link.engine.retryUnsaved();
    expect(countOutbox(db)).toEqual({ normal: 1, low: 0, quarantined: 0 });
  });

  it('a flush that hangs fails, retries and reaches the retrying state with one report', async () => {
    const link = deadLink(kind);
    link.h.dispatch(toggleSound(false));
    await timeOut(link, link.goOnline());
    await settle();
    for (let send = 2; send <= SAVE_RETRY_ALERT_ATTEMPTS; send += 1) {
      await timeOut(link, link.engine.refresh());
    }
    expect(link.h.store.getState().sync.retrying).toBe(true);
    expect(link.reported.map((r) => r.kind)).toEqual([SYNC_ERROR_KIND.SaveStuck]);
    expect(countOutbox(link.h.db).normal).toBe(1);
  });

  it('a pull ends as a failed pull', async () => {
    const link = deadLink(kind);
    await link.goOnline();
    const pulled = link.engine.pull();
    for (let n = 0; n < 2; n += 1) {
      await settle();
      link.timeouts.runNext();
    }
    expect(await pulled).toMatchObject({ ok: false });
  });

  it('a timed-out send halves the next batch, down to one, and keeps retrying', async () => {
    const link = deadLink(kind);
    for (let n = 0; n < 4; n += 1) link.h.dispatch(toggleSound(n % 2 === 0));
    await timeOut(link, link.goOnline());
    await settle();
    for (let send = 2; send <= SAVE_RETRY_ALERT_ATTEMPTS; send += 1) {
      await timeOut(link, link.engine.refresh());
    }
    expect(link.sent).toEqual([4, 2, 1, 1, 1].slice(0, SAVE_RETRY_ALERT_ATTEMPTS));
    expect(link.h.store.getState().sync.retrying).toBe(true);
  });
});
