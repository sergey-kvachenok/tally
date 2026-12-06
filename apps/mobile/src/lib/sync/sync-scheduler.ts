import type { FlushResult } from './outbox-sender';
import { RETRY_BASE_MS, RETRY_MAX_MS, SYNC_DEBOUNCE_MS } from './constants';

// When the outbox is sent: debounced after dispatch, at once on start and when the network
// returns, and after a failure with exponential backoff (capped). One timer at most; nothing
// runs while offline, so there is no loop without a network.

export type Timers = {
  readonly set: (run: () => void, ms: number) => unknown;
  readonly clear: (handle: unknown) => void;
};

export type SchedulerDeps = {
  readonly flush: () => Promise<FlushResult>;
  readonly isOnline: () => boolean;
  readonly timers: Timers;
};

export type SyncScheduler = {
  /** After a dispatch: send once dispatches pause for SYNC_DEBOUNCE_MS. */
  readonly request: () => void;
  /** App start, network back: send now. */
  readonly now: () => void;
  readonly stop: () => void;
};

/** Backoff after `failures` consecutive failed sends. */
export const retryDelayMs = (failures: number): number =>
  Math.min(RETRY_BASE_MS * 2 ** Math.max(failures - 1, 0), RETRY_MAX_MS);

export const createSyncScheduler = (deps: SchedulerDeps): SyncScheduler => {
  let handle: unknown = null;
  let failures = 0;
  const cancel = (): void => {
    if (handle !== null) deps.timers.clear(handle);
    handle = null;
  };
  const schedule = (ms: number): void => {
    cancel();
    handle = deps.timers.set(() => {
      handle = null;
      void run();
    }, ms);
  };
  const run = async (): Promise<void> => {
    if (!deps.isOnline()) return;
    const result = await deps.flush();
    failures = result.ok ? 0 : failures + 1;
    if (!result.ok && handle === null) schedule(retryDelayMs(failures));
  };
  return {
    request: () => {
      schedule(SYNC_DEBOUNCE_MS);
    },
    now: () => {
      failures = 0;
      schedule(0);
    },
    stop: cancel,
  };
};
