import { useEffect, useState } from 'react';

import { systemClock } from '@/lib/runtime/system-clock';

/** The wall clock in ms, re-read every `tickMs` while the screen shows it (no background work). */
export const useNow = (tickMs: number, enabled = true): number => {
  const [now, setNow] = useState(() => systemClock().getTime());
  useEffect(() => {
    if (!enabled) return undefined;
    const timer = setInterval(() => {
      setNow(systemClock().getTime());
    }, tickMs);
    return () => {
      clearInterval(timer);
    };
  }, [tickMs, enabled]);
  return now;
};
