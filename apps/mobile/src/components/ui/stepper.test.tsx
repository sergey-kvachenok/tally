import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { Stepper } from './stepper';
import type { TapAreaProps } from './tap-area';

// One touch of ± is one commit. react-native-web never ends a press when the finger slides off,
// so the touches are played here in the order React Native's Pressability reports them: a slide
// off and back is press out and press in within one touch, and the press out of a quick tap comes
// late (130 ms after its start) or, before the next tap, not at all.

const buttons = vi.hoisted(() => new Map<string, unknown>());
vi.mock('./tap-area', () => ({
  TapArea: (props: { readonly testID: string }) => {
    buttons.set(props.testID, props);
    return null;
  },
}));

const screen = vi.hoisted(() => ({ blur: new Set<() => void>() }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return {
    useFocusEffect: (effect: () => () => void) => {
      useEffect(() => {
        const leave = effect();
        screen.blur.add(leave);
        return () => {
          screen.blur.delete(leave);
        };
      }, [effect]);
    },
  };
});

const committed: (number | null)[] = [];
let m: Mounted;

const Host = () => {
  const [value, setValue] = useState<number | null>(10);
  return (
    <Stepper
      testID="s"
      label="Label"
      lessLabel="less"
      moreLabel="more"
      keyboardType="default"
      value={value}
      format={String}
      parse={(text) => ({ value: Number(text) })}
      next={(from, direction) => (from ?? 0) + direction}
      onCommit={(next) => {
        committed.push(next);
        setValue(next);
      }}
    />
  );
};

type TouchEvent = 'onPressIn' | 'onPressOut' | 'onTouchEnd' | 'onTouchCancel';
const more = (...events: readonly TouchEvent[]) => {
  for (const event of events)
    act(() => {
      (buttons.get('s-more') as TapAreaProps)[event]?.();
    });
};
const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const shown = () => m.container.querySelector('input')?.value;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  committed.length = 0;
  m = mount(<Host />);
});
afterEach(() => {
  m.unmount();
  vi.useRealTimers();
});

describe('Stepper', () => {
  it('is one commit for a hold whose finger slid off and came back; it stands still outside', () => {
    more('onPressIn', 'onPressOut');
    pass(5_000);
    expect(shown()).toBe('11');
    more('onPressIn');
    pass(100);
    expect(committed).toEqual([]);
    more('onPressOut', 'onTouchEnd');
    pass(5_000);
    expect(committed).toEqual([12]);
  });

  it('is one commit when the finger goes up outside the button', () => {
    more('onPressIn', 'onPressOut', 'onTouchEnd');
    expect(committed).toEqual([11]);
  });

  it('is one commit when the system takes the touch, and nothing repeats after it', () => {
    more('onPressIn', 'onTouchCancel');
    pass(5_000);
    more('onPressOut');
    expect(committed).toEqual([11]);
  });

  it('is one commit for a hold during which the field loses its focus', () => {
    const field = m.container.querySelector('input');
    act(() => {
      field?.focus();
    });
    more('onPressIn');
    act(() => {
      field?.blur();
    });
    pass(400);
    expect(committed).toEqual([]);
    expect(shown()).toBe('12');
    more('onTouchEnd');
    expect(committed).toEqual([12]);
  });

  it('commits what is reached when the screen loses its focus, and nothing repeats after it', () => {
    more('onPressIn');
    act(() => {
      for (const leave of screen.blur) leave();
    });
    pass(5_000);
    more('onTouchEnd');
    expect(committed).toEqual([11]);
  });

  it('is two commits for two quick taps', () => {
    more('onPressIn', 'onTouchEnd', 'onPressIn', 'onTouchEnd', 'onPressOut');
    pass(5_000);
    expect(committed).toEqual([11, 12]);
  });
});
