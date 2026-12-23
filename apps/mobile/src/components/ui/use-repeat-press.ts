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
  /** The touch stepped while held, or the screen was left under it: its tap adds no step. */
  const isSpent = useRef(false);
  /** Steps were made whose gesture is not complete yet. */
  const isReleaseDue = useRef(false);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const stop = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const step = useCallback(() => {
    isReleaseDue.current = true;
    latest.current.onStep();
  }, []);
  const release = useCallback(() => {
    if (!isReleaseDue.current) return;
    isReleaseDue.current = false;
    latest.current.onRelease();
  }, []);
  // Whatever ended the last touch, and even if nothing said so. It comes just after the press in on a
  // phone and before it in a browser, so it leaves the timer alone.
  const onTouchStart = useCallback(() => {
    isSpent.current = false;
    release();
  }, [release]);
  // Also when the finger slides back, still in the same touch.
  const onPressIn = useCallback(() => {
    stop();
    const tick = (n: number) => {
      timer.current = setTimeout(() => {
        isSpent.current = true;
        step();
        tick(n + 1);
      }, repeatDelayMs(n));
    };
    tick(0);
  }, [step, stop]);
  // A phone reports the tap before the end of the touch, a browser after it; a mouse has no touch.
  const onPress = useCallback(() => {
    stop();
    if (!isSpent.current) step();
    isSpent.current = false;
    release();
  }, [release, step, stop]);
  const onTouchEnd = useCallback(() => {
    stop();
    release();
  }, [release, stop]);
  /** One step without a touch. */
  const stepOnce = useCallback(() => {
    step();
    release();
  }, [release, step]);
  useOnLeave(() => {
    if (timer.current !== null) isSpent.current = true;
    onTouchEnd();
  });
  const touch = {
    onTouchStart,
    onPressIn,
    onPress,
    onPressOut: stop,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
  };
  return { touch, stepOnce };
};
