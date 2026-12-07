import { COMMAND_KIND, COMMAND_SOURCE, REFUSAL_REASON } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { countOutbox } from '../db/outbox';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { SYNC_ERROR_KIND } from './report-sync-error';
import { createEngineHarness } from './testing/engine-harness';

// A server error is not a refusal: the command stays at the head of the queue and is sent
// again with the backoff, in order. After SAVE_RETRY_ALERT_ATTEMPTS failed sends of the same
// head the phone says "cannot save right now, retrying" and reports it once.

const toggleSound = (n: number) => ({
  kind: COMMAND_KIND.UpdateSettings,
  source: COMMAND_SOURCE.Ui,
  payload: { soundEnabled: n % 2 === 0 },
});

const stuckReports = (harness: ReturnType<typeof createEngineHarness>) =>
  harness.reported.filter((r) => r.kind === SYNC_ERROR_KIND.SaveStuck);

describe('server errors retry', () => {
  it('a transport that throws keeps every command, in order, never quarantined', async () => {
    const harness = createEngineHarness();
    harness.server.throws = new Error('socket hang up');
    harness.h.dispatch(toggleSound(1));
    harness.h.dispatch(toggleSound(2));
    const queued = harness.h.db.all('select command_id from outbox order by client_ts');
    await harness.goOnline();
    expect(countOutbox(harness.h.db)).toEqual({ normal: 2, low: 0, quarantined: 0 });
    harness.server.throws = null;
    await harness.engine.refresh();
    expect(harness.server.received.map((c) => ({ command_id: c.commandId }))).toEqual(queued);
    expect(countOutbox(harness.h.db)).toEqual({ normal: 0, low: 0, quarantined: 0 });
  });

  it('after the limit of failed sends: the retrying state and one report, still retrying', async () => {
    const harness = createEngineHarness();
    harness.server.answer = (c) => ({
      commandId: c.commandId,
      result: COMMAND_RESULT.Refused,
      refusalReason: REFUSAL_REASON.ApplyFailed,
    });
    harness.h.dispatch(toggleSound(1));
    await harness.goOnline();
    for (let send = 2; send < SAVE_RETRY_ALERT_ATTEMPTS; send += 1) await harness.engine.refresh();
    expect(harness.h.store.getState().sync.retrying).toBe(false);
    await harness.engine.refresh();
    expect(harness.h.store.getState().sync.retrying).toBe(true);
    await harness.engine.refresh();
    expect(stuckReports(harness)).toHaveLength(1);
    expect(harness.server.received).toHaveLength(SAVE_RETRY_ALERT_ATTEMPTS + 1);
    harness.server.answer = (c) => ({ commandId: c.commandId, result: COMMAND_RESULT.Applied });
    await harness.engine.refresh();
    expect(harness.h.store.getState().sync).toMatchObject({ retrying: false, pendingNormal: 0 });
  });
});
