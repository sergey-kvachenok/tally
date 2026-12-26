import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { userSettingsSchema } from '@tally/shared/model';
import { TEST_ID } from '@tally/shared/testing';

import { PART_TEST_ID, TOAST_TEST_ID } from '@/components/ui';
import { createSqliteReadModel } from '@/lib/db/sqlite-read-model';
import { failingDb } from '@/lib/db/testing/failing-db';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import {
  createHarness,
  type Harness,
  openSettingsDb,
  settingsInput,
} from '@/lib/store/testing/harness';
import { showToast, TOAST_KIND, toastStore } from '@/lib/store/toast-store';
import { mount, type Mounted } from '@/testing/render-harness';

import { ToastHost } from './toast-host';

// Requirements 1: a change that can be undone shows «Отменить» for 5 seconds.

const TOAST_ACTION = PART_TEST_ID.action(TOAST_TEST_ID);

let m: Mounted;
let h: Harness;
let db: ReturnType<typeof failingDb>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  db = failingDb(openSettingsDb());
  h = createHarness(db, undefined, toastStore);
  registerDispatcher(h.dispatch, h.gesture);
  m = mount(<ToastHost />);
});

afterEach(() => {
  m.unmount();
  registerDispatcher(null, (fn) => fn());
  toastStore.setState({ current: null });
  vi.useRealTimers();
});

const byTestId = (id: string): HTMLElement | null =>
  m.container.querySelector(`[data-testid="${id}"]`);
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
/** The row's own fields: an undo moves its clocks forward. */
const settings = () =>
  userSettingsSchema.parse(createSqliteReadModel(h.db, TEST_ID.User).getSettings(TEST_ID.User));

const change = () => {
  act(() => {
    h.dispatch(settingsInput({ weightUnit: 'lb', defaultRestSec: 45 }));
  });
};

describe('ToastHost', () => {
  it('keeps «Отменить» for 5 seconds', () => {
    change();
    pass(4_999);
    expect(byTestId(TOAST_ACTION)?.textContent).toBe('Отменить');
    pass(1);
    expect(byTestId(TOAST_TEST_ID)).toBeNull();
  });

  it('undoes on the tap: the rows equal those before, and the toast is gone', () => {
    const before = settings();
    change();
    expect(settings()).not.toEqual(before);
    act(() => {
      byTestId(TOAST_ACTION)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(settings()).toEqual(before);
    expect(byTestId(TOAST_TEST_ID)).toBeNull();
  });

  it('an undo the database could not finish leaves everything as it was, to be tapped again', () => {
    const undo = () => {
      act(() => {
        byTestId(TOAST_ACTION)?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    };
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const before = settings();
    change();
    const changed = settings();
    // The transaction of the whole undo: that of its command is inside it.
    db.failOnce('RELEASE tx_0');
    undo();
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
    expect(settings()).toEqual(changed);
    expect(h.store.getState().settings).toMatchObject(changed);
    undo();
    expect(settings()).toEqual(before);
    expect(byTestId(TOAST_TEST_ID)).toBeNull();
  });

  it('keeps a message without an action for the prototype’s 2.4 seconds', () => {
    act(() => {
      const message = { key: 'toast.gestureFailed' } as const;
      showToast(toastStore, { kind: TOAST_KIND.Refusal, message });
    });
    pass(2_399);
    expect(byTestId(TOAST_TEST_ID)).not.toBeNull();
    expect(byTestId(TOAST_ACTION)).toBeNull();
    pass(1);
    expect(byTestId(TOAST_TEST_ID)).toBeNull();
  });
});
