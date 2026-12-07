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
import { hangingClient } from './testing/hanging-client';

// The network dies mid-request: no answer, no error. Every request times out
// (request-timeout.ts), so a discard ends with nothing changed and a flush fails like any
// network failure: the queue keeps retrying and reaches the "retrying" state.

/** The engine over a client whose requests never answer; returns it and its timeouts. */
const deadLink = () => {
  const client = hangingClient();
  const harness = createEngineHarness({ gateway: client.gateway });
  writeSyncMeta(harness.h.db, SYNC_META_KEY.DeviceRegisteredFor, TEST_ID.User);
  return { ...harness, timeouts: client.timers };
};

/** Lets the pending request start, makes it time out, and waits for `run` to settle. */
const timeOut = async <T>(link: ReturnType<typeof deadLink>, run: Promise<T>): Promise<T> => {
  await settle();
  link.timeouts.runNext();
  return run;
};

describe('requests that never answer', () => {
  it('a discard ends with nothing changed; a Retry works again afterwards', async () => {
    const link = deadLink();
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
    const link = deadLink();
    link.h.dispatch({
      kind: COMMAND_KIND.UpdateSettings,
      source: COMMAND_SOURCE.Ui,
      payload: { soundEnabled: false },
    });
    await timeOut(link, link.goOnline());
    await settle();
    for (let send = 2; send <= SAVE_RETRY_ALERT_ATTEMPTS; send += 1) {
      await timeOut(link, link.engine.refresh());
    }
    expect(link.h.store.getState().sync.retrying).toBe(true);
    expect(link.reported.map((r) => r.kind)).toEqual([SYNC_ERROR_KIND.SaveStuck]);
    expect(countOutbox(link.h.db).normal).toBe(1);
  });
});
