import { DEFAULT_OVERTIME_SIGNAL_SEC } from '@tally/shared/model';
import { useEffect, useRef } from 'react';

import { HAPTIC } from '@/lib/haptics/haptic-kind';
import { haptic } from '@/lib/haptics/haptics';
import { selectSettings } from '@/lib/store/selectors';
import { useAppStore } from '@/lib/store/use-app-store';

import { signalsDue } from '../lib/stopwatch';

/**
 * In-app signals of a running timed set: a vibration at the target, then every N seconds over
 * it (user_settings.overtime_signal_sec, default 10, null = once). Lock-screen signals: S7.
 */
export const useTimedSignals = (elapsed: number | null, targetSec: number | null): void => {
  const settings = useAppStore(selectSettings);
  const interval = settings === null ? DEFAULT_OVERTIME_SIGNAL_SEC : settings.overtimeSignalSec;
  const vibrate = settings?.vibrationEnabled ?? true;
  const played = useRef(0);
  const due = elapsed === null ? 0 : signalsDue(elapsed, targetSec, interval);
  useEffect(() => {
    if (due === 0) played.current = 0;
    if (due > played.current) {
      played.current = due;
      if (vibrate) haptic(HAPTIC.Signal);
    }
  }, [due, vibrate]);
};
