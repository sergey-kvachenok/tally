import { act } from 'react';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { Mark } from './mark';

// The mark of a new row fades (requirements 4.6); with reduced motion nothing moves, and it goes as
// late. react-native-web ends every animation at once in a test, so what is asked of it is read.

let m: Mounted;
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

describe('the mark of a new row', () => {
  it.each([
    ['fades', false, { toValue: 0, duration: 1_800 }],
    ['stands still, then goes, with reduced motion', true, { delay: 1_800, duration: 0 }],
  ])('%s', async (_name, isStill, asked) => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(isStill);
    const timing = vi.spyOn(Animated, 'timing');
    const onEnd = vi.fn();
    await act(async () => {
      m = mount(
        <Mark onEnd={onEnd}>
          <Text>row</Text>
        </Mark>,
      );
      await Promise.resolve();
    });
    expect(timing).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.objectContaining(asked),
    );
    expect(onEnd).toHaveBeenCalledOnce();
  });
});
