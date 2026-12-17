import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createEngineHarness } from './testing/engine-harness';

// A server error is not a refusal: the command stays at the head of the queue and is sent
// again with the backoff, in order. After SAVE_RETRY_ALERT_ATTEMPTS failed sends of the same
// head the phone says "cannot save right now, retrying" and reports it
// once; failed sends are not reported one by one.

const toggleSound = (n: number) => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: n % 2 === 0 },
});

type Harness = ReturnType<typeof createEngineHarness>;

/** The server cannot apply the commands `fails` picks (apply_failed); it applies the rest. */
const failWith = (harness: Harness, fails: (commandId: string) => boolean) => {
  harness.server.answer = (c) =>
    fails(c.commandId)
      ? {
          commandId: c.commandId,
          result: COMMAND_RESULT.Refused,
          refusalReason: REFUSAL_REASON.ApplyFailed,
        }
      : { commandId: c.commandId, result: COMMAND_RESULT.Applied };
};

const refreshTimes = async (harness: Harness, times: number) => {
  for (let n = 0; n < times; n += 1) await harness.engine.refresh();
};

describe('server errors retry', () => {
  it('a transport that throws keeps every command, in order, never quarantined', async () => {
    const harness = createEngineHarness();
    harness.server.throws = new Error('socket hang up');
    harness.h.dispatch(toggleSound(1));
    harness.h.dispatch(toggleSound(2));
    const queued = harness.h.db.all('select command_id from outbox order by client_ts');
    await harness.goOnline();
    expect(countOutbox(harness.h.db)).toEqual({ pending: 2, quarantined: 0 });
    harness.server.throws = null;
    await harness.engine.refresh();
    expect(harness.server.received.map((c) => ({ command_id: c.commandId }))).toEqual(queued);
    expect(countOutbox(harness.h.db)).toEqual({ pending: 0, quarantined: 0 });
  });

  it('after the limit of failed sends: the retrying state and one report in all', async () => {
    const harness = createEngineHarness();
    failWith(harness, () => true);
    harness.h.dispatch(toggleSound(1));
    await harness.goOnline();
    await refreshTimes(harness, SAVE_RETRY_ALERT_ATTEMPTS - 2);
    expect(harness.h.store.getState().sync.retrying).toBe(false);
    await harness.engine.refresh();
    expect(harness.h.store.getState().sync.retrying).toBe(true);
    await refreshTimes(harness, SAVE_RETRY_ALERT_ATTEMPTS);
    expect(harness.server.received).toHaveLength(SAVE_RETRY_ALERT_ATTEMPTS * 2);
    expect(harness.reported.map((r) => r.kind)).toEqual([SYNC_ERROR_KIND.SaveStuck]);
    failWith(harness, () => false);
    await harness.engine.refresh();
    expect(harness.h.store.getState().sync).toMatchObject({ retrying: false, pending: 0 });
  });

  it('a later head starts its own count: not retrying after its first failure', async () => {
    const harness = createEngineHarness();
    harness.h.dispatch(toggleSound(1));
    harness.h.dispatch(toggleSound(2));
    const [first] = harness.h.db.all('select command_id from outbox order by client_ts');
    failWith(harness, (id) => id === first?.command_id);
    await harness.goOnline();
    await refreshTimes(harness, SAVE_RETRY_ALERT_ATTEMPTS - 1);
    expect(harness.h.store.getState().sync.retrying).toBe(true);
    failWith(harness, (id) => id !== first?.command_id);
    await harness.engine.refresh();
    expect(countOutbox(harness.h.db).pending).toBe(1);
    expect(harness.h.store.getState().sync.retrying).toBe(false);
  });
});
