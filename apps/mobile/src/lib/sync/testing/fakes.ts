import type { Command } from '@tally/shared/commands';
import { COMMAND_RESULT } from '@tally/shared/model';

import type { CommandOutcome, InvokeFunction } from '../apply-commands-transport';
import type { Timers } from '../../runtime/system-timers';

// Test doubles at the supabase-js boundary: an Edge Function whose network can be switched
// off and whose server answers per command, and timers the test runs by hand.

export const networkError = (): Error =>
  Object.assign(new Error('Failed to send a request to the Edge Function'), {
    name: 'FunctionsFetchError',
  });

/** A fake server's answer for one command; the fake adds its position and the keys left out. */
export type FakeAnswer = Pick<CommandOutcome, 'commandId' | 'result'> &
  Partial<Pick<CommandOutcome, 'refusalReason' | 'duplicate'>>;

type FakeServer = {
  online: boolean;
  received: Command[];
  calls: number;
  answer: (command: Command) => FakeAnswer;
};

const applied = (command: Command): FakeAnswer => ({
  commandId: command.commandId,
  result: COMMAND_RESULT.Applied,
});

export const createFakeServer = (): FakeServer => ({
  online: false,
  received: [],
  calls: 0,
  answer: applied,
});

export const fakeInvoke =
  (server: FakeServer): InvokeFunction =>
  (_name, body) => {
    server.calls += 1;
    if (!server.online) return Promise.resolve({ data: null, error: networkError() });
    const { commands } = body as { commands: Command[] };
    server.received.push(...commands);
    const results = commands.map((command, index) => ({
      refusalReason: null,
      duplicate: false,
      ...server.answer(command),
      index,
    }));
    return Promise.resolve({ data: { results }, error: null });
  };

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
