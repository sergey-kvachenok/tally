import { describe, expect, it } from 'vitest';

import { RETRY_BASE_MS, RETRY_MAX_MS, SYNC_DEBOUNCE_MS } from './constants';
import type { FlushResult } from './outbox-sender';
import { createSyncScheduler, retryDelayMs } from './sync-scheduler';
import { manualTimers, settle } from './testing/fakes';

const OK: FlushResult = { ok: true, confirmed: 0, quarantined: 0 };
const FAILED: FlushResult = { ok: false, failure: 'network', detail: 'offline' };

const setup = (results: FlushResult[], online = true) => {
  const timers = manualTimers();
  let flushes = 0;
  const scheduler = createSyncScheduler({
    flush: () => Promise.resolve(results[flushes++] ?? OK),
    isOnline: () => online,
    timers,
  });
  return { timers, scheduler, flushes: () => flushes };
};

describe('sync scheduler', () => {
  it('debounces requests into one send', async () => {
    const { timers, scheduler, flushes } = setup([]);
    scheduler.request();
    scheduler.request();
    scheduler.request();
    expect(timers.pending()).toEqual([SYNC_DEBOUNCE_MS]);
    timers.runNext();
    await settle();
    expect(flushes()).toBe(1);
  });

  it('never sends while offline', async () => {
    const { timers, scheduler, flushes } = setup([], false);
    scheduler.now();
    timers.runNext();
    await settle();
    expect(flushes()).toBe(0);
    expect(timers.pending()).toEqual([]);
  });

  it('retries a failed send with growing backoff and stops after success', async () => {
    const { timers, scheduler, flushes } = setup([FAILED, FAILED, OK]);
    scheduler.now();
    timers.runNext();
    await settle();
    expect(timers.pending()).toEqual([RETRY_BASE_MS]);
    timers.runNext();
    await settle();
    expect(timers.pending()).toEqual([RETRY_BASE_MS * 2]);
    timers.runNext();
    await settle();
    expect(flushes()).toBe(3);
    expect(timers.pending()).toEqual([]);
  });

  it('caps the backoff and cancels on stop', () => {
    expect(retryDelayMs(1)).toBe(RETRY_BASE_MS);
    expect(retryDelayMs(100)).toBe(RETRY_MAX_MS);
    const { timers, scheduler } = setup([]);
    scheduler.request();
    scheduler.stop();
    expect(timers.pending()).toEqual([]);
  });
});
