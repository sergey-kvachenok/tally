import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ToastHost } from '@/components/toast-host';
import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { patchSync } from '@/lib/store/store-writes';
import { showToast, TOAST_KIND, toastStore } from '@/lib/store/toast-store';
import { mount, type Mounted, rendered } from '@/testing/render-harness';
import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import { ROW_FIELD } from '../actions/row-values';
import { createWorkoutFixture, type WorkoutFixture } from '../testing/workout-fixture';
import { WorkoutScreen } from './workout-screen';

// Render counts (state-model.md): a change re-renders only the components whose slice changed.

let f: WorkoutFixture;
let m: Mounted;

beforeEach(() => {
  vi.useFakeTimers();
  appStore.setState(INITIAL_APP_STATE, true);
  f = createWorkoutFixture({ cards: 4, sets: 3, timed: true }, undefined, appStore);
  registerDispatcher(f.h.dispatch, f.h.gesture);
  m = mount(
    <>
      <WorkoutScreen testID="screen" />
      <ToastHost />
    </>,
  );
  void act(() => vi.advanceTimersByTime(10));
  m.reset();
}, SLOW_TEST_TIMEOUT_MS);

afterEach(() => {
  m.unmount();
  registerDispatcher(null);
  vi.useRealTimers();
}, SLOW_TEST_TIMEOUT_MS);

describe('render counts of the workout screen', { timeout: SLOW_TEST_TIMEOUT_MS }, () => {
  it('SetDraft of the active row re-renders that row only', () => {
    act(() => {
      f.actions.setValue(ROW_FIELD.Reps, 8);
    });
    expect(rendered(m)).toEqual([`ActiveSetRow:${f.setId(0, 0)}`]);
  });

  it('LogSet re-renders the logged row and the next one, not the other cards or the list', () => {
    act(() => {
      f.actions.check();
    });
    const names = rendered(m);
    expect(names).toEqual(
      expect.arrayContaining([`SetRow:${f.setId(0, 0)}`, `ActiveSetRow:${f.setId(0, 1)}`]),
    );
    expect(
      names.filter(
        (n) => !n.includes(f.setId(0, 0)) && !n.includes(f.setId(0, 1)) && n !== 'ToastHost',
      ),
    ).toEqual([]);
  });

  it('a tick of the clock re-renders the clock only', () => {
    void act(() => vi.advanceTimersByTime(1000));
    expect(rendered(m)).toEqual(['ElapsedClock']);
  });

  it('a network change re-renders the offline cloud only', () => {
    act(() => {
      patchSync(appStore, { online: !appStore.getState().sync.online });
    });
    expect(rendered(m)).toEqual(['OfflineIndicator']);
  });

  it('a toast re-renders the toast host only', () => {
    act(() => {
      showToast(toastStore, { id: 't', kind: TOAST_KIND.Info, message: { key: 'toast.addSet' } });
    });
    expect(rendered(m)).toEqual(['ToastHost']);
  });
});
