import { COMMAND_KIND, type Command } from '@tally/shared/commands';
import { MESSAGE_KEY } from '@tally/shared/i18n';
import { testUuid } from '@tally/shared/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { snapshotLocalDb } from '../db/testing/snapshot';
import { registerDispatcher, undoToast } from './dispatcher-registry';
import { createHarness, settingsInput } from './testing/harness';
import { TOAST_KIND, toastStore } from './toast-store';

// The toast's "Undo" through the app-wide registry (dispatcher-registry.ts): an undo whose inverse
// is refused rolls the whole undo back and says so in a refusal toast.

describe('undoToast', () => {
  afterEach(() => {
    registerDispatcher(null, (fn) => fn());
    toastStore.setState({ current: null });
  });

  it('rolls an undo with a refused inverse back and shows a refusal toast', () => {
    const h = createHarness();
    registerDispatcher(h.dispatch, h.gesture);
    h.dispatch(settingsInput({ theme: 'night' }));
    const [before, shown] = [snapshotLocalDb(h.db), h.store.getState()];
    const back: Command = { kind: COMMAND_KIND.UpdateSettings, payload: { theme: 'chalk' } };
    // Valid, and refused: the phone has no such exercise.
    const refused: Command = { kind: COMMAND_KIND.DeleteExercise, payload: { id: testUuid(99) } };
    const done = undoToast({
      kind: TOAST_KIND.Undo,
      message: { key: MESSAGE_KEY.ToastUpdateSettings },
      inverses: [back, refused],
    });
    expect(done).toBe(false);
    expect(snapshotLocalDb(h.db)).toEqual(before);
    expect(h.store.getState()).toEqual(shown);
    expect(toastStore.getState().current).toMatchObject({
      kind: TOAST_KIND.Refusal,
      message: { key: MESSAGE_KEY.ToastUndoFailed },
    });
  });
});
