import { useCallback, useEffect, useRef } from 'react';

import { useOnLeave } from '@/lib/navigation/use-on-leave';

import { repeatDelayMs } from './repeat-delay';

/** Press handlers that act once on press and keep acting, faster and faster, while held. */
export const useRepeatPress = (action: () => void) => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(action);
  useEffect(() => {
    latest.current = action;
  });
  const stop = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const start = useCallback(() => {
    stop();
    latest.current();
    const tick = (n: number) => {
      timer.current = setTimeout(() => {
        latest.current();
        tick(n + 1);
      }, repeatDelayMs(n));
    };
    tick(0);
  }, [stop]);
  useOnLeave(stop);
  return { onPressIn: start, onPressOut: stop };
};
