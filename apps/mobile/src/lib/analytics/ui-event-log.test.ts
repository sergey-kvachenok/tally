import { TAB, UI_EVENT_KIND } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { readOutboxBatch } from '../db/outbox';
import { countingDb } from '../db/testing/counting-db';
import { openMigratedNodeDb } from '../db/testing/node-local-db';
import { createHarness } from '../store/testing/harness';
import { createUiEventBuffer, UI_EVENT_BUFFER } from './ui-event-log';

const setup = () => {
  const db = countingDb(openMigratedNodeDb());
  const h = createHarness(db);
  let scheduled: (() => void) | null = null;
  const buffer = createUiEventBuffer({
    dispatch: h.dispatch,
    batch: (write) => {
      h.gesture(write);
    },
    now: () => new Date(0).toISOString(),
    timers: {
      set: (run) => {
        scheduled = run;
        return 1;
      },
      clear: () => {
        scheduled = null;
      },
    },
  });
  let notified = 0;
  h.store.subscribe(() => {
    notified += 1;
  });
  db.reset();
  return { db, h, buffer, fire: () => scheduled?.(), notified: () => notified };
};

const tap = (s: ReturnType<typeof setup>, n = 0) => {
  s.buffer.log(UI_EVENT_KIND.Tap, TAB.Today, `b${String(n)}`);
};

describe('telemetry buffer', () => {
  it('a tap runs no statement and notifies no store', () => {
    const s = setup();
    tap(s);
    expect(s.db.statements()).toBe(0);
    expect(s.notified()).toBe(0);
    expect(s.buffer.size()).toBe(1);
  });

  it('the timer writes the buffered events in one transaction, no store notification', () => {
    const s = setup();
    for (let i = 0; i < 5; i += 1) tap(s, i);
    s.fire();
    expect(readOutboxBatch(s.h.db, 100)).toHaveLength(5);
    expect(s.db.byOp().savepoint).toBe(1 + 5);
    expect(s.notified()).toBe(0);
    expect(s.buffer.size()).toBe(0);
  });

  it('writes at once when maxEvents gather; the buffer never grows past it', () => {
    const s = setup();
    for (let i = 0; i < UI_EVENT_BUFFER.maxEvents * 3; i += 1) {
      tap(s, i);
      expect(s.buffer.size()).toBeLessThan(UI_EVENT_BUFFER.maxEvents);
    }
    expect(readOutboxBatch(s.h.db, 100)).toHaveLength(UI_EVENT_BUFFER.maxEvents * 3);
  });

  it('flush with nothing buffered writes nothing', () => {
    const s = setup();
    s.buffer.flush();
    expect(s.db.statements()).toBe(0);
  });
});
