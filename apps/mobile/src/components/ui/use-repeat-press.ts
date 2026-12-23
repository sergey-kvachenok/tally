import { useCallback, useEffect, useRef } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';

import { repeatDelayMs } from './repeat-delay';

type Handlers = {
  /** One step. */
  readonly onStep: () => void;
  /** The gesture that made steps is complete. */
  readonly onRelease: () => void;
};

/**
 * Touch handlers of a button that steps: a tap is one step when the finger goes up, and a held one
 * steps again and again, faster and faster. A touch that became a scroll or slid off before the first
 * step changes nothing: only `onPress` says that a touch was a tap.
 */
export const useRepeatPress = (handlers: Handlers) => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Of the last touch. A press starts again when the finger slides back, still in the same touch.
  const isTouchOver = useRef(true);
  /** It has stepped while held, or the screen was left under it: going up adds no step. */
  const isSpent = useRef(false);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const stop = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const onPressIn = useCallback(() => {
    stop();
    if (isTouchOver.current) isSpent.current = false;
    isTouchOver.current = false;
    const tick = (n: number) => {
      timer.current = setTimeout(() => {
        isSpent.current = true;
        latest.current.onStep();
        tick(n + 1);
      }, repeatDelayMs(n));
    };
    tick(0);
  }, [stop]);
  // A phone reports the tap before the end of the touch, a browser after it: either may come first.
  const onPress = useCallback(() => {
    stop();
    isTouchOver.current = true;
    if (!isSpent.current) latest.current.onStep();
    latest.current.onRelease();
  }, [stop]);
  const endTouch = useCallback(() => {
    stop();
    isTouchOver.current = true;
    if (isSpent.current) latest.current.onRelease();
  }, [stop]);
  useOnLeave(() => {
    stop();
    isSpent.current = true;
  });
  return { onPressIn, onPress, onPressOut: stop, onTouchEnd: endTouch, onTouchCancel: endTouch };
};
