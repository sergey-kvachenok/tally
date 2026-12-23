import type { AccessibilityActionEvent } from 'react-native';
import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { mount, type Mounted } from '@/testing/render-harness';

import { Stepper } from './stepper';
import type { TapAreaProps } from './tap-area';

// One touch of ± is one commit. react-native-web never ends a press when the finger slides off,
// so the touches are played here in the order React Native's Pressability reports them: a slide
// off and back is press out and press in within one touch, only a finger that goes up on the button
// is a press, and the press out of a quick tap comes late (130 ms after its start) or, before the
// next tap, not at all.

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

type TouchEvent = 'onPressIn' | 'onPress' | 'onPressOut' | 'onTouchEnd' | 'onTouchCancel';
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
const type = (text: string) => {
  const field = m.container.querySelector('input');
  act(() => {
    field?.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, text);
    field?.dispatchEvent(new window.Event('input', { bubbles: true }));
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

/** The finger goes up on the button: the tap comes before the end of the touch. */
const UP = ['onPressOut', 'onPress', 'onTouchEnd'] as const;

describe('a tap of a stepper', () => {
  it('is one step, when the finger goes up', () => {
    more('onPressIn');
    pass(100);
    expect(shown()).toBe('10');
    more(...UP);
    pass(5_000);
    expect(committed).toEqual([11]);
  });

  it('is one step in a browser too, which reports the tap after the end of the touch', () => {
    more('onPressIn', 'onPressOut', 'onTouchEnd', 'onPress');
    expect(committed).toEqual([11]);
  });

  it('is one step each when two come quickly, whenever the press out comes', () => {
    more('onPressIn', 'onPress', 'onTouchEnd', 'onPressIn', 'onPress', 'onTouchEnd', 'onPressOut');
    pass(5_000);
    expect(committed).toEqual([11, 12]);
  });

  it('is one step for the double tap of a screen reader, which touches nothing', () => {
    act(() => {
      (buttons.get('s-more') as TapAreaProps).onAccessibilityAction?.(
        {} as AccessibilityActionEvent,
      );
    });
    expect(committed).toEqual([11]);
  });

  it('starts from the number still being typed', () => {
    type('20');
    more('onPressIn', ...UP);
    expect(committed).toEqual([21]);
  });
});

describe('a touch of a stepper that is no tap', () => {
  it.each<[string, readonly TouchEvent[]]>([
    ['became a scroll', ['onPressIn', 'onPressOut', 'onTouchCancel']],
    ['became a scroll the system says nothing more of', ['onPressIn', 'onPressOut']],
    ['slid off the button', ['onPressIn', 'onPressOut', 'onTouchEnd']],
  ])('and %s changes nothing, and the next tap is one step', (_, events) => {
    type('20');
    more(...events);
    pass(5_000);
    expect(shown()).toBe('20');
    expect(committed).toEqual([]);
    more('onPressIn', ...UP);
    expect(committed).toEqual([21]);
  });
});

describe('a held stepper', () => {
  it('steps after the first delay, faster and faster, and the release adds none', () => {
    more('onPressIn');
    pass(399);
    expect(shown()).toBe('10');
    pass(1);
    expect(shown()).toBe('11');
    pass(160);
    expect(shown()).toBe('12');
    pass(136);
    expect(shown()).toBe('13');
    expect(committed).toEqual([]);
    more(...UP);
    pass(5_000);
    expect(committed).toEqual([13]);
    more('onPressIn', ...UP);
    expect(committed).toEqual([13, 14]);
  });

  it('is one commit when the finger slid off and came back; it stands still outside', () => {
    more('onPressIn');
    pass(400);
    more('onPressOut');
    pass(5_000);
    expect(shown()).toBe('11');
    more('onPressIn');
    pass(400);
    expect(committed).toEqual([]);
    more(...UP);
    pass(5_000);
    expect(committed).toEqual([12]);
  });

  it.each(['onTouchEnd', 'onTouchCancel'] as const)(
    'keeps its steps when the touch ends outside or is taken away: %s',
    (end) => {
      more('onPressIn');
      pass(400);
      more('onPressOut', end);
      pass(5_000);
      expect(committed).toEqual([11]);
    },
  );

  it('is one commit when the field loses its focus meanwhile', () => {
    const field = m.container.querySelector('input');
    act(() => {
      field?.focus();
    });
    more('onPressIn');
    pass(400);
    act(() => {
      field?.blur();
    });
    pass(160);
    expect(committed).toEqual([]);
    expect(shown()).toBe('12');
    more(...UP);
    expect(committed).toEqual([12]);
  });

  it.each<[string, number, readonly number[]]>([
    ['commits what is reached', 400, [11]],
    ['changes nothing before its first step', 100, []],
  ])('%s when the screen loses its focus, and nothing after it', (_, held, reached) => {
    more('onPressIn');
    pass(held);
    act(() => {
      for (const leave of screen.blur) leave();
    });
    pass(5_000);
    more(...UP);
    expect(committed).toEqual(reached);
  });
});
