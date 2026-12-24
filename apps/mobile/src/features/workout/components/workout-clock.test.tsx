import { WORKOUT_TEST_ID } from '@tally/shared/model';
import { act } from 'react';
import { AppState } from 'react-native';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { WorkoutClock } from './workout-clock';

// One timer, alive only while the clock is on a screen in front and the app is in the foreground.

const NOW = new Date('2026-12-24T10:00:00.400Z');
const listeners = new Set<(state: 'active' | 'background') => void>();
const appIs = (state: 'active' | 'background') => {
  act(() => {
    for (const tell of listeners) tell(state);
  });
};
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

let m: Mounted;
const { byTestId } = gesturesOn(() => m.container);
const shown = () => byTestId(WORKOUT_TEST_ID.Clock).textContent;
const open = (startedAt = '2026-12-24T09:59:00.000Z') => {
  m = mount(<WorkoutClock startedAt={startedAt} place="line" />);
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('active');
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
    const tell = listener as (state: 'active' | 'background') => void;
    listeners.add(tell);
    return { remove: () => listeners.delete(tell) };
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('counts the seconds, and each tick comes with its second', () => {
  open();
  expect(shown()).toBe('1:00');
  // The first 0.4 s of this second had passed.
  pass(600);
  expect(shown()).toBe('1:01');
  pass(1000);
  expect(shown()).toBe('1:02');
  m.unmount();
});

it('has one timer, and leaves none and no listener behind', () => {
  open();
  pass(5000);
  expect(vi.getTimerCount()).toBe(1);
  expect(listeners.size).toBe(1);
  m.unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(listeners.size).toBe(0);
});

it('stands still in the background, and shows the time that passed on the way back', () => {
  open();
  appIs('background');
  expect(vi.getTimerCount()).toBe(0);
  m.reset();
  pass(3_600_000);
  expect(m.renders.get('WorkoutClock')).toBeUndefined();
  appIs('active');
  expect(shown()).toBe('1:01:00');
  expect(vi.getTimerCount()).toBe(1);
  m.unmount();
});

it('shows no time below zero when the clock of the phone went back', () => {
  open('2026-12-24T10:05:00.000Z');
  expect(shown()).toBe('0:00');
  m.unmount();
});

it.each([
  ['9:59', '10:00', '2026-12-24T09:50:01.000Z'],
  ['59:59', '1:00:00', '2026-12-24T09:00:01.000Z'],
])('in a header the tick from %s to %s takes no other room', (before, after, startedAt) => {
  m = mount(<WorkoutClock startedAt={startedAt} place="header" />);
  /** What the layout is made of: all but what stands out of it. */
  const inPlace = () => {
    const copy = m.container.cloneNode(true) as HTMLElement;
    const all = [...m.container.querySelectorAll('*')];
    const copies = [...copy.querySelectorAll('*')];
    for (const [at, element] of all.entries()) {
      if (window.getComputedStyle(element).position === 'absolute') copies[at]?.remove();
    }
    return copy.innerHTML;
  };
  const room = inPlace();
  expect(room).not.toContain(before);
  expect(shown()).toBe(before);
  pass(1000);
  expect(shown()).toBe(after);
  expect(inPlace()).toBe(room);
  m.unmount();
});
