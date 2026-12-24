import { act, useEffect, useMemo, useState } from 'react';
import { Animated, AppState, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, measured } from '@/testing/layout';
import { setReducedMotion } from '@/testing/reduced-motion';
import { mount, type Mounted } from '@/testing/render-harness';
import { cellAround, gesturesOn } from '@/testing/screen-gestures';

import { DragScroll } from './drag-scroll';
import { SortableList } from './sortable-list';

// A drag as the user does it, over the real touch system of react-native-web. That Android's own scroll
// view leaves the finger to it, a device says.

const LINE = { flexDirection: 'row', flexWrap: 'wrap' } as const;
const CELL = {};
const HEIGHTS: Readonly<Record<string, number>> = {
  ...{ a: 50, b: 50, c: 50, d: 80, e: 50 },
  ...{ u: 175, v: 140, w: 140, x: 175, y: 140, z: 140 },
};

/** A list of eight lines, 50 high each, where 200 of them are seen from the top of the page. */
const LONG = 'ABCDEFGHIJKLMNOPQRSTUVWX';
const LINES = 8;
const SCROLL = 'scroll';
let seenHeight = 200;

let m: Mounted;
const taken = vi.fn<(ids: readonly string[]) => boolean>(() => true);
const drawn = vi.fn();
const { find, byTestId, drag } = gesturesOn(() => m.container);

/** Another list than the one that is shown, as after an answer of the server. */
let showOnly: (ids: string) => void;
const renderItem = (id: string, isLifted: boolean) => {
  drawn(id);
  return <Text testID={id}>{isLifted ? `${id} lifted` : id}</Text>;
};
const List = ({ first }: { readonly first: string }) => {
  const [shown, setShown] = useState(first);
  const ids = useMemo(() => shown.split(''), [shown]);
  useEffect(() => {
    showOnly = setShown;
  }, []);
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

const cellOf = (id: string) => cellAround(byTestId(id));
const placeOf = (id: string) => cellOf(id).style.transform;
const heightOf = (id: string) => cellOf(id).style.height;
const isLifted = () => m.container.textContent.includes('lifted');
const open = async (first = 'abcde') => {
  m = mount(<List first={first} />);
  await measured();
  drawn.mockClear();
};

beforeEach(() => {
  seenHeight = 200;
  taken.mockReset().mockReturnValue(true);
  layOut((element) => {
    const texts = element.querySelectorAll('[data-testid]');
    return texts.length === 1
      ? { width: 100, height: HEIGHTS[element.textContent[0] ?? ''] ?? 50 }
      : { width: 300, height: element.contains(find(SCROLL)) ? seenHeight : LINES * 50 };
  });
  setReducedMotion(true);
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

  it('the finger decides where it goes up, also over a border its last move did not cross', async () => {
    await open();
    const over = drag('a');
    over.by(40, 0);
    over.up(30, 0);
    expect(taken.mock.calls).toEqual([[['b', 'a', 'c', 'd', 'e']]]);
    const back = drag('b');
    back.by(70, 0);
    expect(placeOf('a')).toBe('translateX(0px) translateY(0px)');
    back.up(-40, 0);
    expect(taken).toHaveBeenCalledOnce();
    expect(placeOf('b')).toBe('translateX(0px) translateY(0px)');
  });

  it('a finger that goes up elsewhere without one move has dragged too', async () => {
    await open();
    drag('a').up(100, 0);
    expect(taken.mock.calls).toEqual([[['b', 'a', 'c', 'd', 'e']]]);
  });

  it('is not lower while an element is lifted than before it, and gets lower after', async () => {
    await open('uvwxyz');
    const height = () => cellOf('x').parentElement?.style.height;
    expect(height()).toBe('350px');
    const finger = drag('x');
    finger.by(100, -175);
    // «x» stands beside «u» now: the second line has only low ones.
    expect(placeOf('w')).toBe('translateX(0px) translateY(175px)');
    expect(height()).toBe('350px');
    finger.up();
    expect(height()).toBe('315px');
  });

  it('is not lower either than it got while the element is lifted', async () => {
    await open('uxvwyz');
    const height = () => cellOf('x').parentElement?.style.height;
    expect(height()).toBe('315px');
    const finger = drag('x');
    finger.by(0, 175);
    expect(height()).toBe('350px');
    finger.by(0, -175);
    expect(height()).toBe('350px');
    finger.up();
    expect(height()).toBe('315px');
  });

  it('a drag that is over before anything is drawn leaves the element at its place', async () => {
    await open();
    act(() => {
      const finger = drag('a');
      finger.by(70, 20);
      finger.cancel();
    });
    await act(() => new Promise((done) => setTimeout(done, 400)));
    expect(isLifted()).toBe(false);
    expect(placeOf('a')).toBe('translateX(0px) translateY(0px)');
    expect(taken).not.toHaveBeenCalled();
  });

  it('a finger on another element ends the drag', async () => {
    await open();
    const first = drag('a');
    first.by(70, 0);
    const second = drag('c');
    expect(isLifted()).toBe(false);
    first.by(10, 0);
    second.by(-70, 0);
    second.up();
    first.up();
    expect(taken).not.toHaveBeenCalled();
    expect(placeOf('c')).toBe('translateX(200px) translateY(0px)');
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

  it('the others go to their places at once while motion is reduced, and move once it is not', async () => {
    const changeSetting = setReducedMotion(true);
    const timing = vi.spyOn(Animated, 'timing');
    const durations = () => new Set(timing.mock.calls.map(([, { duration }]) => duration));
    await open();
    const finger = drag('a');
    finger.by(100, 0);
    expect(durations()).toEqual(new Set([0]));
    finger.cancel();
    changeSetting(false);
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

describe('a sortable list that scrolls', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  /** A finger at the very edge scrolls 9.6 in a frame of 16 ms; the first frame begins the count. */
  const frames = (count: number) => {
    act(() => {
      vi.advanceTimersByTime(count * 16);
    });
  };
  const openLong = async () => {
    m = mount(
      <DragScroll testID={SCROLL} contentContainerStyle={{}}>
        <List first={LONG} />
      </DragScroll>,
    );
    await measured();
  };
  const offset = () => byTestId(SCROLL).scrollTop;
  /** «A» is taken in its middle and held at the bottom edge, where the finger rests. */
  const holdAtBottom = async () => {
    const finger = drag('A', { x: 50, y: 25 });
    await measured();
    finger.by(0, 175);
    return finger;
  };

  it('scrolls down under a resting finger; the element stays under it, and the order follows', async () => {
    await openLong();
    const finger = await holdAtBottom();
    expect(placeOf('A')).toBe('translateX(0px) translateY(175px)');
    frames(11);
    expect(offset()).toBeCloseTo(96);
    expect(placeOf('A')).toBe('translateX(0px) translateY(271px)');
    // The finger may go on meanwhile, and up again beside where it was.
    finger.up(100, 0);
    expect(taken.mock.calls.map(([ids]) => ids.join(''))).toEqual(['BCDEFGHIJKLMNOPQARSTUVWX']);
    frames(5);
    expect(offset()).toBeCloseTo(96);
  });

  it('stops at the end of the list, and scrolls up again to the beginning', async () => {
    await openLong();
    const down = await holdAtBottom();
    frames(100);
    expect(offset()).toBe(200);
    expect(vi.getTimerCount()).toBe(0);
    expect(placeOf('A')).toBe('translateX(0px) translateY(375px)');
    down.up();
    const up = drag('X', { x: 250, y: 175 });
    await measured();
    up.by(0, -170);
    frames(100);
    expect(offset()).toBe(0);
    expect(placeOf('X')).toBe('translateX(200px) translateY(-20px)');
    up.up();
    expect(taken.mock.calls.map(([ids]) => ids.join(''))).toEqual([
      'BCDEFGHIJKLMNOPQRSTUVAWX',
      'BCXDEFGHIJKLMNOPQRSTUVAW',
    ]);
  });

  it('stops when the finger leaves the edge', async () => {
    await openLong();
    const finger = await holdAtBottom();
    frames(11);
    finger.by(0, -100);
    frames(20);
    expect(offset()).toBeCloseTo(96);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not scroll for a mere touch at the edge, only once the finger moved', async () => {
    await openLong();
    const finger = drag('J', { x: 50, y: 190 });
    await measured();
    finger.by(0, 3);
    frames(20);
    expect(offset()).toBe(0);
    finger.by(0, 7);
    frames(20);
    expect(offset()).toBeGreaterThan(100);
  });

  it.each([['cancel'], ['secondFinger']] as const)('%s ends the scrolling at once', async (end) => {
    await openLong();
    const finger = await holdAtBottom();
    frames(11);
    finger[end]();
    expect(vi.getTimerCount()).toBe(0);
    finger.by(0, 5);
    frames(20);
    expect(offset()).toBeCloseTo(96);
    expect(placeOf('A')).toBe('translateX(0px) translateY(0px)');
    expect(isLifted()).toBe(false);
    expect(taken).not.toHaveBeenCalled();
  });

  it('a list that changes while it scrolls ends the drag, and the next one is a drag again', async () => {
    await openLong();
    await holdAtBottom();
    frames(11);
    act(() => {
      showOnly(LONG.slice(1));
    });
    expect(vi.getTimerCount()).toBe(0);
    frames(20);
    expect(offset()).toBeCloseTo(96);
    expect(taken).not.toHaveBeenCalled();
    // The list hears a finger's scroll again: the drag begins from where that left it.
    act(() => {
      const list = byTestId(SCROLL);
      list.scrollTop = 150;
      list.dispatchEvent(new window.Event('scroll'));
    });
    const next = drag('K', { x: 50, y: 25 });
    expect(isLifted()).toBe(true);
    await measured();
    next.by(0, -20);
    frames(3);
    expect(offset()).toBeCloseTo(150 - 2 * 9.6 * (1 - 5 / 64));
    next.up(100, 20);
    expect(taken).toHaveBeenCalledOnce();
  });

  it('a list that loses another element under the finger puts the lifted one back', async () => {
    await openLong();
    const finger = await holdAtBottom();
    frames(11);
    act(() => {
      showOnly(LONG.slice(0, -1));
    });
    expect(isLifted()).toBe(false);
    expect(placeOf('A')).toBe('translateX(0px) translateY(0px)');
    finger.by(10, 0);
    finger.up();
    expect(placeOf('A')).toBe('translateX(0px) translateY(0px)');
    expect(taken).not.toHaveBeenCalled();
  });

  it('a list that goes away while it scrolls leaves no frame behind', async () => {
    await openLong();
    await holdAtBottom();
    frames(11);
    act(() => {
      m.unmount();
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('scrolls nothing when all of it is seen', async () => {
    seenHeight = 400;
    await openLong();
    const finger = drag('A', { x: 50, y: 25 });
    await measured();
    finger.by(0, 375);
    frames(20);
    expect(offset()).toBe(0);
    finger.up();
    expect(taken.mock.calls.map(([ids]) => ids.join(''))).toEqual(['BCDEFGHIJKLMNOPQRSTUVAWX']);
  });

  it('draws no element again while it scrolls over the same order', async () => {
    await openLong();
    await holdAtBottom();
    frames(2);
    drawn.mockClear();
    frames(2);
    expect(offset()).toBeCloseTo(28.8);
    expect(drawn).not.toHaveBeenCalled();
  });
});
