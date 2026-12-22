import type { Timers } from '../../runtime/system-timers';

// Timers a test fires by hand, and a wait for queued promise callbacks: the deadlines of the
// sync code (request-timeout.ts) run on them.

export type ManualTimers = Timers & {
  readonly pending: () => readonly number[];
  readonly runNext: () => void;
  /** Lets `ms` pass: runs what is due by then, in the order it is due. */
  readonly advance: (ms: number) => void;
};

/** Timers that fire only when the test says so. */
export const manualTimers = (): ManualTimers => {
  let next = 0;
  let now = 0;
  const queue = new Map<number, { run: () => void; ms: number; due: number }>();
  return {
    set: (run, ms) => {
      next += 1;
      queue.set(next, { run, ms, due: now + ms });
      return next;
    },
    clear: (handle) => {
      queue.delete(handle as number);
    },
    pending: () => [...queue.values()].map((t) => t.ms),
    runNext: () => {
      const [first] = queue.entries();
      if (!first) return;
      queue.delete(first[0]);
      first[1].run();
    },
    advance: (ms) => {
      now += ms;
      const due = [...queue].filter(([, timer]) => timer.due <= now);
      for (const [handle, timer] of due.sort(([, a], [, b]) => a.due - b.due)) {
        if (queue.delete(handle)) timer.run();
      }
    },
  };
};

/** Microtask turns settle waits: enough for a pass and the read of the catalog after it. */
const SETTLE_TURNS = 200;

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < SETTLE_TURNS; i += 1) await Promise.resolve();
};
