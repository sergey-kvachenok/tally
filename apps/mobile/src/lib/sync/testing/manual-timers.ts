import type { Timers } from '../../runtime/system-timers';

// Timers a test fires by hand, and a wait for queued promise callbacks: the deadlines of the
// sync code (request-timeout.ts) run on them.

export type ManualTimers = Timers & {
  readonly pending: () => readonly number[];
  readonly runNext: () => void;
};

/** Timers that fire only when the test says so. */
export const manualTimers = (): ManualTimers => {
  let next = 0;
  const queue = new Map<number, { run: () => void; ms: number }>();
  return {
    set: (run, ms) => {
      next += 1;
      queue.set(next, { run, ms });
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
  };
};

/** Microtask turns settle waits: enough for a request to reach its timer. */
const SETTLE_TURNS = 100;

/** Lets queued promise callbacks run. */
export const settle = async (): Promise<void> => {
  for (let i = 0; i < SETTLE_TURNS; i += 1) await Promise.resolve();
};
