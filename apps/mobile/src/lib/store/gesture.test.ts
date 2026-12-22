import { COMMAND_KIND } from '@tally/shared/commands';
import { columnNamesOf, TABLE_NAME, userSettingsSchema } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { snapshotLocalDb } from '../db/testing/snapshot';
import { mergeToasts } from './gesture';
import { createHarness, settingsInput } from './testing/harness';
import { TOAST_KIND } from './toast-store';

const REST_TIMER_COLUMN = columnNamesOf(userSettingsSchema).restTimerEnabled;

describe('a gesture', () => {
  it('that throws after a dispatch rolls back SQLite, the store, the count and the toast', () => {
    const h = createHarness();
    h.dispatch(settingsInput({ theme: 'night' }));
    // Every table: the settings row, the outbox records and the dispatch sequence counter.
    const before = snapshotLocalDb(h.db);
    const toast = h.toasts.getState().current;
    const pending = countPending(h.db);
    let notified = 0;
    h.store.subscribe(() => {
      notified += 1;
    });
    expect(() =>
      h.gesture(() => {
        h.dispatch(settingsInput({ restTimerEnabled: false }));
        throw new Error('bug in the gesture');
      }),
    ).toThrow('bug in the gesture');
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.db.all(`SELECT ${REST_TIMER_COLUMN} FROM ${TABLE_NAME.UserSettings}`)).toEqual([
      { [REST_TIMER_COLUMN]: 1 },
    ]);
    expect(h.store.getState().settings?.restTimerEnabled).toBe(true);
    expect(h.store.getState().sync.pending).toBe(pending);
    expect(countPending(h.db)).toBe(pending);
    expect(h.toasts.getState().current).toBe(toast);
    expect(notified).toBeLessThanOrEqual(1);
  });

  it("shows one toast whose Undo runs every command's inverse, newest first", () => {
    const h = createHarness();
    h.gesture(() => {
      h.dispatch(settingsInput({ restTimerEnabled: false }));
      h.gesture(() => h.dispatch(settingsInput({ theme: 'night' })));
    });
    const toast = h.toasts.getState().current;
    if (toast?.kind !== TOAST_KIND.Undo) throw new Error('expected one undo toast');
    expect(toast.inverses.map((i) => i.payload)).toEqual([
      { theme: 'chalk' },
      { restTimerEnabled: true },
    ]);
  });
});

describe('mergeToasts', () => {
  const undo = (id: string) => ({
    id,
    kind: TOAST_KIND.Undo,
    message: { key: 'ToastUpdateSettings' },
    inverses: [{ kind: COMMAND_KIND.UpdateSettings, payload: { restTimerEnabled: true } }],
  });
  it('one toast stays as it is; a refusal wins', () => {
    const one = undo('a') as never;
    expect(mergeToasts([one])).toBe(one);
    const refusal = { id: 'b', kind: TOAST_KIND.Refusal, message: { key: 'r' } } as never;
    expect(mergeToasts([refusal, one])).toBe(refusal);
    expect(mergeToasts([])).toBeNull();
  });
});
