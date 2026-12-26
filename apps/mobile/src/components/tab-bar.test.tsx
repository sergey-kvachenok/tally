import { TAB, TABS, tabTestId } from '@tally/shared/model';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { type AppHarness, startAppHarness } from '@/testing/app-harness';
import { mount, type Mounted } from '@/testing/render-harness';
import { leaveAndReturn } from '@/testing/screen-focus';
import { gesturesOn } from '@/testing/screen-gestures';

import { TabBar } from './tab-bar';
import { DOUBLE_TAP_MS } from './ui/use-one-at-a-time';

vi.mock('expo-router', async () => {
  const { useFocusEffect } = await import('@/testing/screen-focus');
  return { useFocusEffect };
});

const navigateToTab = vi.fn();
const props = {
  state: { index: 0, routes: TABS.map((tab) => ({ key: tab, name: tab })) },
  emitter: { emit: () => ({ defaultPrevented: false }) },
  navigateToTab,
  insets: { top: 0, bottom: 0, left: 0, right: 0 },
} as unknown as BottomTabBarProps;
const { tap } = gesturesOn(() => document.body);
let app: AppHarness;
let m: Mounted;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  navigateToTab.mockClear();
  app = startAppHarness();
  m = mount(<TabBar {...props} />);
});
afterEach(() => {
  m.unmount();
  app.stop();
  vi.useRealTimers();
});

it('takes no second fast tap on «Завершить» of the workout that was over it, and takes a later one', () => {
  leaveAndReturn();
  tap(tabTestId(TAB.Progress));
  expect(navigateToTab).not.toHaveBeenCalled();
  act(() => {
    vi.advanceTimersByTime(DOUBLE_TAP_MS);
  });
  tap(tabTestId(TAB.Progress));
  expect(navigateToTab).toHaveBeenCalledExactlyOnceWith(TAB.Progress);
});

it('takes the first tap when the app was just opened', () => {
  tap(tabTestId(TAB.Library));
  expect(navigateToTab).toHaveBeenCalledExactlyOnceWith(TAB.Library);
});
