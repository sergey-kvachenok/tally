import { describe, expect, it } from 'vitest';

import { createAppStore } from '../store/app-store';
import { SAVE_RETRY_ALERT_ATTEMPTS } from './constants';
import { createFlushReport } from './flush-report';
import { type FlushResult, SENDER_FAILURE } from './outbox-sender';
import { type SyncErrorKind, SYNC_ERROR_KIND } from './report-sync-error';

// What failed flushes report: a failure before sending once per run (a send or a success
// ends the run), a waiting command once at the limit, a missing session never (the gate
// reports it).

const setup = () => {
  const reported: SyncErrorKind[] = [];
  const tell = createFlushReport({ store: createAppStore() }, (kind) => reported.push(kind));
  return { tell, reported };
};

const deferredFails: FlushResult = { ok: false, failure: SENDER_FAILURE.Deferred, detail: 'x' };
const sendFails: FlushResult = {
  ok: false,
  failure: SENDER_FAILURE.ServerError,
  detail: 'apply_failed',
  waiting: { attempts: 1, telemetry: false },
};

describe('flush report', () => {
  it('a failure before sending is reported once per run; a send in between starts a new run', () => {
    const { tell, reported } = setup();
    tell(deferredFails);
    tell(deferredFails);
    tell(sendFails);
    tell(deferredFails);
    expect(reported).toEqual([SYNC_ERROR_KIND.Flush, SYNC_ERROR_KIND.Flush]);
  });

  it('a flush without the session is not reported here', () => {
    const { tell, reported } = setup();
    tell({ ok: false, failure: SENDER_FAILURE.NoSession, detail: 'no session' });
    expect(reported).toEqual([]);
  });

  it('a waiting command is reported once, at the limit', () => {
    const { tell, reported } = setup();
    for (let attempts = 1; attempts <= SAVE_RETRY_ALERT_ATTEMPTS + 2; attempts += 1) {
      tell({ ...sendFails, waiting: { attempts, telemetry: false } });
    }
    expect(reported).toEqual([SYNC_ERROR_KIND.SaveStuck]);
  });
});
