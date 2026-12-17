import { COMMAND_KIND, COMMAND_SOURCE, type InverseCommand } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { describe, expect, it } from 'vitest';

import { countPending } from '../db/outbox';
import { createDispatchGroup, runInverses } from './dispatch-group';
import { createHarness, settingsInput } from './testing/harness';

const ui = COMMAND_SOURCE.Ui;
const message = { key: MESSAGE_KEY.ToastUpdateSettings };

const setup = () => {
  const h = createHarness();
  return { h, group: createDispatchGroup(h.dispatch, h.toasts, h.gesture) };
};

const settingsOf = (h: ReturnType<typeof setup>['h']) => {
  const settings = h.store.getState().settings;
  return { theme: settings?.theme, soundEnabled: settings?.soundEnabled };
};

describe('dispatchGroup: one gesture, several commands, one "Undo"', () => {
  it('applies every command and offers one undo of all of them, newest first', () => {
    const { h, group } = setup();
    const results = group(
      [settingsInput({ theme: 'night' }), settingsInput({ soundEnabled: false })],
      message,
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect(settingsOf(h)).toEqual({ theme: 'night', soundEnabled: false });
    const toast = h.toasts.getState().current;
    if (toast?.kind !== 'undo') throw new Error('expected one undo toast');
    expect(toast.inverses.map((inverse) => inverse.payload)).toEqual([
      { soundEnabled: true },
      { theme: 'chalk' },
    ]);
    expect(runInverses(h.dispatch, toast.inverses, ui, h.gesture)).toBe(true);
    expect(settingsOf(h)).toEqual({ theme: 'chalk', soundEnabled: true });
  });

  it('a failing command rolls back the ones already applied and says the gesture failed', () => {
    const { h, group } = setup();
    const pending = countPending(h.db).normal;
    const results = group(
      [settingsInput({ theme: 'night' }), settingsInput({ defaultRestSec: -1 })],
      message,
    );
    expect(results.map((r) => r.ok)).toEqual([false, false]);
    expect(settingsOf(h)).toEqual({ theme: 'chalk', soundEnabled: true });
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.store.getState().sync.pendingNormal).toBe(pending);
    expect(h.toasts.getState().current).toMatchObject({
      kind: 'refusal',
      message: { key: MESSAGE_KEY.ToastGestureFailed },
    });
  });

  it('a failing inverse rolls the whole undo back (nothing half undone)', () => {
    const { h } = setup();
    h.dispatch(settingsInput({ theme: 'night' }));
    const pending = countPending(h.db).normal;
    const back = { kind: COMMAND_KIND.UpdateSettings, payload: { theme: 'chalk' } } as const;
    // An empty patch is refused by validation: the undo stops there.
    const broken = { kind: COMMAND_KIND.UpdateSettings, payload: {} } as InverseCommand;
    expect(runInverses(h.dispatch, [back, broken], ui, h.gesture)).toBe(false);
    expect(settingsOf(h).theme).toBe('night');
    expect(countPending(h.db).normal).toBe(pending);
    expect(h.store.getState().sync.pendingNormal).toBe(pending);
  });
});
