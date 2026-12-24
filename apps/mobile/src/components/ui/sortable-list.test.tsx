import { act, useMemo, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, measured } from '@/testing/layout';
import { mount, type Mounted } from '@/testing/render-harness';
import { gesturesOn } from '@/testing/screen-gestures';

import { SortableList } from './sortable-list';

// A drag as the user does it, over the real touch system of react-native-web. That Android's own scroll
// view leaves the finger to it, a device says.

const LINE = { flexDirection: 'row', flexWrap: 'wrap' } as const;
const CELL = {};
const HEIGHTS: Readonly<Record<string, number>> = { a: 50, b: 50, c: 50, d: 80, e: 50 };

let m: Mounted;
const taken = vi.fn<(ids: readonly string[]) => boolean>(() => true);
const drawn = vi.fn();
const { byTestId, drag } = gesturesOn(() => m.container);

const renderItem = (id: string, isLifted: boolean) => {
  drawn(id);
  return <Text testID={id}>{isLifted ? `${id} lifted` : id}</Text>;
};
const List = ({ first }: { readonly first: string }) => {
  const [shown, setShown] = useState(first);
  const ids = useMemo(() => shown.split(''), [shown]);
  return (
    <SortableList
      ids={ids}
      line={LINE}
      cell={CELL}
      renderItem={renderItem}
      onReorder={(next) => {
        if (taken(next)) setShown(next.join(''));
      }}
    />
  );
};

const cellOf = (id: string): HTMLElement => {
  const cell = byTestId(id).parentElement?.parentElement;
  if (!cell) throw new Error(`no cell of ${id}`);
  return cell;
};
const placeOf = (id: string) => cellOf(id).style.transform;
const heightOf = (id: string) => cellOf(id).style.height;
const isLifted = () => m.container.textContent.includes('lifted');
const open = async (first = 'abcde') => {
  m = mount(<List first={first} />);
  await measured();
  drawn.mockClear();
};

const reduceMotion = (isReduced: boolean) => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(isReduced);
};

beforeEach(() => {
  taken.mockReset().mockReturnValue(true);
  layOut((element) => {
    const texts = element.querySelectorAll('[data-testid]');
    return texts.length === 1
      ? { width: 100, height: HEIGHTS[element.textContent] ?? 0 }
      : { width: 300, height: 0 };
  });
  reduceMotion(true);
});
afterEach(() => {
  m.unmount();
  vi.restoreAllMocks();
});

describe('a sortable list', () => {
  it('puts every element at its place, each as high as its line', async () => {
    await open();
    expect(['a', 'c', 'e'].map(placeOf)).toEqual([
      'translateX(0px) translateY(0px)',
      'translateX(200px) translateY(0px)',
      'translateX(100px) translateY(50px)',
    ]);
    expect(['c', 'd', 'e'].map(heightOf)).toEqual(['50px', '80px', '80px']);
  });

  it('lifts an element at the touch; it follows the finger and the others make room', async () => {
    await open();
    const finger = drag('a');
    expect(byTestId('a').textContent).toBe('a lifted');
    finger.by(30, 4);
    expect(placeOf('a')).toBe('translateX(30px) translateY(4px)');
    expect(placeOf('b')).toBe('translateX(100px) translateY(0px)');
    finger.by(30, 0);
    expect(placeOf('a')).toBe('translateX(60px) translateY(4px)');
    expect(placeOf('b')).toBe('translateX(0px) translateY(0px)');
    expect(taken).not.toHaveBeenCalled();
    finger.up();
    expect(taken.mock.calls).toEqual([[['b', 'a', 'c', 'd', 'e']]]);
    expect(placeOf('a')).toBe('translateX(100px) translateY(0px)');
    expect(isLifted()).toBe(false);
  });

  it('draws nothing while the finger moves over the same order, and no other element at all', async () => {
    await open();
    const finger = drag('a');
    expect(drawn.mock.calls).toEqual([['a']]);
    drawn.mockClear();
    for (let move = 0; move < 20; move += 1) finger.by(2, 0);
    expect(drawn).not.toHaveBeenCalled();
    finger.up();
    expect(taken).not.toHaveBeenCalled();
  });

  it('a second drag starts from the new order', async () => {
    await open();
    const first = drag('a');
    first.by(200, 0);
    first.up();
    const second = drag('e');
    second.by(-100, -50);
    second.up();
    expect(taken.mock.calls.map(([ids]) => ids.join(''))).toEqual(['bcade', 'ebcad']);
  });

  it('a touch without a move, and a move there and back, change nothing', async () => {
    await open();
    drag('b').up();
    const finger = drag('b');
    finger.by(100, 0);
    finger.by(-100, 0);
    finger.up();
    expect(taken).not.toHaveBeenCalled();
    expect(isLifted()).toBe(false);
  });

  const over = (finger: ReturnType<typeof drag>) => {
    expect(isLifted()).toBe(false);
    expect(placeOf('a')).toBe('translateX(0px) translateY(0px)');
    expect(placeOf('b')).toBe('translateX(100px) translateY(0px)');
    // What is left of the same touch moves nothing.
    finger.by(50, 0);
    expect(placeOf('a')).toBe('translateX(0px) translateY(0px)');
    finger.up();
    expect(taken).not.toHaveBeenCalled();
  };
  it.each([
    ['the system took away', 'cancel'],
    ['a second finger joined', 'secondFinger'],
  ] as const)('a touch %s leaves the order and nothing lifted', async (_name, end) => {
    await open();
    const finger = drag('a');
    finger.by(100, 0);
    expect(placeOf('b')).toBe('translateX(0px) translateY(0px)');
    finger[end]();
    over(finger);
  });

  it('the app going to the background leaves the order and nothing lifted', async () => {
    const heard: ((state: 'background') => void)[] = [];
    vi.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      heard.push(listener);
      return { remove: () => undefined };
    });
    await open();
    const finger = drag('a');
    finger.by(100, 0);
    act(() => {
      for (const tell of heard) tell('background');
    });
    over(finger);
  });

  it('an order that was not taken goes back', async () => {
    taken.mockReturnValue(false);
    await open();
    const finger = drag('a');
    finger.by(100, 0);
    finger.up();
    expect(taken).toHaveBeenCalledOnce();
    expect(placeOf('a')).toBe('translateX(0px) translateY(0px)');
    expect(placeOf('b')).toBe('translateX(100px) translateY(0px)');
  });

  it('the others go to their places at once with reduced motion only', async () => {
    const timing = vi.spyOn(Animated, 'timing');
    const durations = () => new Set(timing.mock.calls.map(([, { duration }]) => duration));
    await open();
    drag('a').by(100, 0);
    expect(durations()).toEqual(new Set([0]));
    m.unmount();
    reduceMotion(false);
    await open();
    timing.mockClear();
    drag('a').by(100, 0);
    expect(durations()).toEqual(new Set([150]));
  });

  it('another width of the window measures and places them anew', async () => {
    await open();
    layOut((element) =>
      element.querySelectorAll('[data-testid]').length === 1
        ? { width: 150, height: 90 }
        : { width: 300, height: 0 },
    );
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(320);
    act(() => {
      window.dispatchEvent(new window.Event('resize'));
    });
    await measured();
    expect(placeOf('c')).toBe('translateX(0px) translateY(90px)');
  });
});
