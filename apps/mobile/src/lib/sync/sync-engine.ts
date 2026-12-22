import type { Timers } from '../runtime/system-timers';
import { SYNC_RETRY_BASE_MS, SYNC_RETRY_MAX_MS } from './constants';
import { SYNC_STOP } from './outcome-class';
import type { SyncPassResult } from './sync-pass';

// When a sync pass runs (decisions/offline.md, "When the phone syncs"): one at a time, only in the
// foreground, after a dispatch, at the start and at a return to the foreground, and again after a
// pass that stopped to back off. A phone with nothing to do has no timer pending. The
// network coming back starts none: the backoff's largest wait is how late the sync notices it.

export type SyncEngine = {
  /** There may be something to send. Runs a pass soon, but never ahead of a backoff or a hold. */
  readonly wake: () => void;
  /**
   * The app started or came to the foreground, or the user decided about a refusal: a pass at once,
   * whatever held the last one.
   */
  readonly resume: () => void;
  /** The app left the foreground: nothing starts any more, and a waiting retry is dropped. */
  readonly pause: () => void;
};

type SyncEngineDeps = {
  /** One pass; it calls `onProgress` when it got something done, and never rejects. */
  readonly runPass: (onProgress: () => void) => Promise<SyncPassResult>;
  readonly timers: Timers;
  readonly isActive: () => boolean;
};

/** What was asked for while a pass ran. */
const ASKED = { Nothing: 'nothing', Wake: 'wake', Resume: 'resume' } as const;
type Asked = (typeof ASKED)[keyof typeof ASKED];

/** The wait before the next try after `failures` in a row without progress. */
const retryDelay = (failures: number): number =>
  Math.min(SYNC_RETRY_MAX_MS, SYNC_RETRY_BASE_MS * 2 ** (failures - 1));

export const createSyncEngine = ({ runPass, timers, isActive }: SyncEngineDeps): SyncEngine => {
  /** The one timer: the next pass, now or after a backoff. A wake while it waits is its pass's. */
  let next: { readonly handle: unknown } | null = null;
  let isRunning = false;
  let isHeld = false;
  let failures = 0;
  let asked: Asked = ASKED.Nothing;

  const cancel = (): void => {
    if (next !== null) timers.clear(next.handle);
    next = null;
  };

  // Always through a timer: a pass never starts inside the gesture that woke it, whose
  // transaction may still roll back.
  const schedule = (ms: number): void => {
    cancel();
    next = {
      handle: timers.set(() => {
        next = null;
        void run();
      }, ms),
    };
  };

  /** What follows a pass, given how it ended and what was asked for meanwhile. */
  const settle = (result: SyncPassResult): void => {
    const stop = result.done ? null : result.stop;
    isHeld = stop === SYNC_STOP.Held && asked !== ASKED.Resume;
    if (result.done) failures = 0;
    if (stop === SYNC_STOP.Backoff) failures += 1;
    if (!isActive()) return;
    if (asked === ASKED.Resume || (result.done && asked === ASKED.Wake)) schedule(0);
    else if (stop === SYNC_STOP.Backoff) schedule(retryDelay(failures));
  };

  const run = async (): Promise<void> => {
    if (!isActive()) return;
    isRunning = true;
    asked = ASKED.Nothing;
    const result = await runPass(() => {
      failures = 0;
    });
    isRunning = false;
    settle(result);
  };

  return {
    wake: () => {
      if (isRunning) asked = asked === ASKED.Nothing ? ASKED.Wake : asked;
      else if (next === null && !isHeld && isActive()) schedule(0);
    },
    resume: () => {
      if (!isActive()) return;
      isHeld = false;
      if (isRunning) asked = ASKED.Resume;
      else schedule(0);
    },
    pause: cancel,
  };
};
