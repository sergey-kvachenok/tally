import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DOUBLE_TAP_MS, useOneAtATime } from '@/components/ui/use-one-at-a-time';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { useGuardOnReturn } from './use-guard-on-return';

const screen = vi.hoisted(() => ({ onFocus: (): (() => void) => () => undefined }));
vi.mock('expo-router', () => ({
  useFocusEffect: (onFocus: () => () => void) => {
    screen.onFocus = onFocus;
  },
}));

let m: Mounted;
const gesture = vi.fn();
const Guarded = () => {
  const oneAtATime = useOneAtATime();
  useGuardOnReturn(oneAtATime);
  return (
    <button
      data-testid="button"
      onClick={() => {
        oneAtATime(gesture);
      }}
    />
  );
};
const { tap } = gesturesOn(() => m.container);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  m = mount(<Guarded />);
});
afterEach(() => {
  m.unmount();
  vi.useRealTimers();
});

it('a tap right after a form over the screen went away is not for the screen, a later one is', () => {
  // The screen opens: its first tap counts at once.
  const blur = screen.onFocus();
  tap('button');
  expect(gesture).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(DOUBLE_TAP_MS);

  blur();
  screen.onFocus();
  tap('button');
  expect(gesture).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(DOUBLE_TAP_MS);
  tap('button');
  expect(gesture).toHaveBeenCalledTimes(2);
});
