import { COMMAND_KIND, COMMAND_SOURCE } from '@tally/shared/commands';
import type { UiEventKind } from '@tally/shared/model';

import { systemClock } from '../runtime/system-clock';
import type { Dispatch } from '../store/dispatch-types';
import { dispatchCommand, runGesture } from '../store/dispatcher-registry';

// Telemetry (LogUiEvent, priority low) is buffered in memory and written to the outbox in one
// transaction: when UI_EVENT_BUFFER.maxEvents gather, UI_EVENT_BUFFER.flushMs after the first
// one, and when the app goes to the background. A tap opens no transaction and touches no
// store. Not user-facing: events before the runtime is ready (not_ready) are dropped.

export type UiEventLogger = (kind: UiEventKind, screen: string, element: string | null) => void;

export const UI_EVENT_BUFFER = { maxEvents: 20, flushMs: 30_000 } as const;

export type UiEventTimers = {
  readonly set: (run: () => void, ms: number) => unknown;
  readonly clear: (handle: unknown) => void;
};

export type UiEventBuffer = {
  readonly log: UiEventLogger;
  /** Writes the buffered events now (one transaction). */
  readonly flush: () => void;
  readonly size: () => number;
};

type Pending = {
  readonly kind: UiEventKind;
  readonly screen: string;
  readonly element: string | null;
  readonly occurredAt: string;
};

export type UiEventBufferDeps = {
  readonly dispatch: Dispatch;
  /** Runs the writes as one transaction. */
  readonly batch: (write: () => void) => void;
  readonly now: () => string;
  readonly timers: UiEventTimers;
};

export const createUiEventBuffer = (deps: UiEventBufferDeps): UiEventBuffer => {
  let events: Pending[] = [];
  let timer: unknown = null;
  const write = (event: Pending) =>
    deps.dispatch({
      kind: COMMAND_KIND.LogUiEvent,
      source: COMMAND_SOURCE.Ui,
      payload: ({ newId }) => ({ eventId: newId(), ...event }),
    });
  const flush = () => {
    if (timer !== null) deps.timers.clear(timer);
    timer = null;
    const pending = events;
    events = [];
    if (pending.length > 0)
      deps.batch(() => {
        pending.forEach(write);
      });
  };
  const log: UiEventLogger = (kind, screen, element) => {
    events.push({ kind, screen, element, occurredAt: deps.now() });
    if (events.length >= UI_EVENT_BUFFER.maxEvents) flush();
    else timer ??= deps.timers.set(flush, UI_EVENT_BUFFER.flushMs);
  };
  return { log, flush, size: () => events.length };
};

const TIMERS: UiEventTimers = {
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export const uiEvents: UiEventBuffer = createUiEventBuffer({
  dispatch: dispatchCommand,
  batch: (write) => {
    runGesture(write);
  },
  now: () => systemClock().toISOString(),
  timers: TIMERS,
});

export const logUiEvent: UiEventLogger = uiEvents.log;
