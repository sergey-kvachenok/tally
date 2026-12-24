import { createContext, useCallback, useEffect, useRef } from 'react';

/** Two taps closer than this are one, tapped twice. */
export const DOUBLE_TAP_MS = 400;

type OneAtATime = (gesture: () => void) => void;

/** Of the list a row is in; a row in no such list runs each of its gestures. */
export const OneAtATimeContext = createContext<OneAtATime>((gesture) => {
  gesture();
});

/**
 * For taps that take their own button away: another row comes under the finger, and a second fast tap was
 * not meant for it. Runs a gesture unless another has just run.
 */
export const useOneAtATime = (): OneAtATime => {
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (waiting.current !== null) clearTimeout(waiting.current);
    },
    [],
  );
  return useCallback((gesture) => {
    if (waiting.current !== null) return;
    waiting.current = setTimeout(() => {
      waiting.current = null;
    }, DOUBLE_TAP_MS);
    gesture();
  }, []);
};
