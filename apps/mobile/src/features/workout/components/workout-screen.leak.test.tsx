import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { INITIAL_APP_STATE } from '@/lib/store/app-state';
import { appStore } from '@/lib/store/app-store';
import { registerDispatcher } from '@/lib/store/dispatcher-registry';
import { mount } from '@/testing/render-harness';
import { SLOW_TEST_TIMEOUT_MS } from '@/testing/test-timeouts';

import { createWorkoutFixture, type WorkoutFixture } from '../testing/workout-fixture';
import { WorkoutScreen } from './workout-screen';

// Leaks (state-model.md): opening and closing the screen many times leaves no timer, store
// subscription or system listener behind; the store's caches stay bounded by the workout.

let f: WorkoutFixture;
let listeners = 0;

beforeEach(() => {
  vi.useFakeTimers();
  appStore.setState(INITIAL_APP_STATE, true);
  f = createWorkoutFixture({ cards: 3, sets: 3, timed: true }, undefined, appStore);
  registerDispatcher(f.h.dispatch, f.h.gesture);
  const add = AccessibilityInfo.addEventListener.bind(AccessibilityInfo);
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((event, handler) => {
    listeners += 1;
    const sub = add(event, handler);
    return {
      remove: () => {
        listeners -= 1;
        sub.remove();
      },
    };
  });
}, SLOW_TEST_TIMEOUT_MS);

afterEach(() => {
  registerDispatcher(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
}, SLOW_TEST_TIMEOUT_MS);

describe('the workout screen leaves nothing behind', { timeout: SLOW_TEST_TIMEOUT_MS }, () => {
  it('after 20 opens and closes: same timers, store subscriptions and listeners as before', () => {
    const before = { subs: appStore.listenerCount(), timers: vi.getTimerCount(), listeners };
    for (let i = 0; i < 20; i += 1) {
      const m = mount(<WorkoutScreen testID="screen" />);
      void act(() => vi.advanceTimersByTime(1500));
      m.unmount();
    }
    expect({ subs: appStore.listenerCount(), timers: vi.getTimerCount(), listeners }).toEqual(
      before,
    );
  });

  it('the exercise cache holds only the exercises on a card', () => {
    for (let i = 0; i < 5; i += 1) {
      f.actions.replace(f.cardId(0), { kind: 'create', name: `New ${String(i)}` });
      f.h.toasts.setState({ current: null });
    }
    const state = appStore.getState();
    const onCards = new Set(state.cardIds.map((id) => state.cardsById[id]?.exerciseId));
    expect(new Set(Object.keys(state.exerciseInfo))).toEqual(onCards);
  });
});
