import { MESSAGE_KEY } from '@tally/shared/i18n';
import { act, type RefObject, useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ShownView } from '@/components/ui';
import { placeToast, showToast, TOAST_KIND, toastStore } from '@/lib/store/toast-store';
import { mount, type Mounted } from '@/testing/render-harness';

import { useMarkedInSight } from './use-marked-in-sight';

// Requirements 4.6: the row of a saved exercise is in sight. The list is 200–700 in the window with
// 1000 px of rows, the marked one the last; a stand-in for the list scrolls no further than it goes.
// On the web it is longer at once; on Android only in the frame after it told its new size.

const LIST = { y: 200, height: 500 };
const ROW = { y: 940, height: 60 };
const TOAST_TOP = 600;

let m: Mounted;
let hook: ReturnType<typeof useMarkedInSight>;
let scrolled = 0;
let isAndroid = false;
let drawnRoom = 0;

const measured = (y: () => number, height: number) =>
  ({
    measureInWindow: (tell: (x: number, y: number, width: number, height: number) => void) => {
      tell(0, y(), 390, height);
    },
  }) as unknown as ShownView;
const mark = measured(() => LIST.y + ROW.y - scrolled, ROW.height);
const content = measured(() => LIST.y - scrolled, ROW.y + ROW.height);
const scrollTo = ({ y }: { readonly y: number }) => {
  scrolled = Math.min(y, ROW.y + ROW.height + (isAndroid ? drawnRoom : hook.room) - LIST.height);
};
const put = <T,>(ref: RefObject<T | null>, value: unknown) => {
  ref.current = value as T;
};
const List = () => {
  const now = useMarkedInSight(true, 20);
  useLayoutEffect(() => {
    hook = now;
  });
  return null;
};

const nextFrame = () => {
  act(() => {
    drawnRoom = hook.room;
    vi.advanceTimersToNextFrame();
  });
};
const sizeTold = () => {
  act(() => {
    hook.listProps.onContentSizeChange();
  });
};
const rowPlaced = () => {
  act(() => {
    hook.onMarkShown(mark);
  });
};
const toastPlaced = () => {
  act(() => {
    showToast(toastStore, {
      id: 'done',
      kind: TOAST_KIND.Done,
      message: { key: MESSAGE_KEY.Undo },
    });
    placeToast(toastStore, TOAST_TOP);
  });
};
const rowEnd = () => LIST.y + ROW.y - scrolled + ROW.height;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  scrolled = 0;
  isAndroid = false;
  drawnRoom = 0;
  m = mount(<List />);
  put(
    hook.frame,
    measured(() => LIST.y, LIST.height),
  );
  put(hook.list, { getScrollResponder: () => ({ scrollTo, getInnerViewRef: () => content }) });
});
afterEach(() => {
  m.unmount();
  toastStore.setState({ current: null, top: null });
  vi.useRealTimers();
});

describe('the last row of a list, marked', () => {
  it.each([
    ['before', [rowPlaced, toastPlaced]],
    ['after', [toastPlaced, rowPlaced]],
  ])('ends above the toast when it has its place %s it', (_, steps) => {
    for (const step of steps) step();
    expect(rowEnd()).toBeLessThan(TOAST_TOP);
  });

  it('ends above the toast on Android, where the list is longer a frame later', () => {
    isAndroid = true;
    rowPlaced();
    toastPlaced();
    sizeTold();
    expect(rowEnd()).toBeGreaterThan(TOAST_TOP);
    nextFrame();
    expect(rowEnd()).toBeLessThan(TOAST_TOP);
  });

  it('is left alone once the user drags the list, until another one is marked', () => {
    isAndroid = true;
    rowPlaced();
    toastPlaced();
    sizeTold();
    hook.listProps.onScrollBeginDrag();
    scrolled = 100;
    nextFrame();
    // Its layout comes again.
    rowPlaced();
    expect(scrolled).toBe(100);
    act(() => {
      hook.onMarkShown(measured(() => LIST.y + ROW.y - scrolled, ROW.height));
    });
    expect(rowEnd()).toBeLessThan(TOAST_TOP);
  });

  it('is left alone when the drag begins before the place of the row is told', () => {
    let answer = (): void => undefined;
    act(() => {
      hook.onMarkShown({
        measureInWindow: (tell: (...at: readonly number[]) => void) => {
          answer = () => {
            tell(0, LIST.y + ROW.y, 390, ROW.height);
          };
        },
      } as unknown as ShownView);
    });
    hook.listProps.onScrollBeginDrag();
    act(answer);
    expect(scrolled).toBe(0);
  });

  it('is left alone when its screen is gone before the next frame', () => {
    rowPlaced();
    sizeTold();
    scrolled = 0;
    m.unmount();
    vi.advanceTimersToNextFrame();
    expect(scrolled).toBe(0);
  });

  it('stays where it is when the toast goes', () => {
    rowPlaced();
    toastPlaced();
    const { room } = hook;
    const before = scrolled;
    act(() => {
      toastStore.setState({ current: null, top: null });
    });
    expect([hook.room, scrolled]).toEqual([room, before]);
  });
});
