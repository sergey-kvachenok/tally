import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { systemClock } from '@/lib/runtime/system-clock';
import { isAppActive, watchActivity } from '@/lib/runtime/watch-activity';

const MS_PER_SEC = 1000;

/** The phone's clock may be set back: a time never runs below zero. */
const msSince = (start: number): number => Math.max(0, systemClock().getTime() - start);

/**
 * The whole seconds since `startedAt`. It counts only while its screen is in front and the app is in the
 * foreground; coming back shows the time that passed.
 */
export const useSecondsSince = (startedAt: string): number => {
  const start = Date.parse(startedAt);
  const [ms, setMs] = useState(() => msSince(start));
  useFocusEffect(
    useCallback(() => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const stop = () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
      };
      const tick = () => {
        const passed = msSince(start);
        setMs(passed);
        // To the next whole second, so that no tick is late by those before it.
        timer = setTimeout(tick, MS_PER_SEC - (passed % MS_PER_SEC));
      };
      if (isAppActive()) tick();
      const stopWatching = watchActivity({ onForeground: tick, onBackground: stop });
      return () => {
        stopWatching();
        stop();
      };
    }, [start]),
  );
  return Math.floor(ms / MS_PER_SEC);
};
