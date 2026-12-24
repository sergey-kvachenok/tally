import { router } from 'expo-router';
import { useCallback } from 'react';

import { useSystemBack } from './use-system-back';

/**
 * The way back to one screen, whatever was open before this one: what it returns is for the header, and
 * the system's back does the same while the screen is in front.
 */
export const useBackTo = (path: string): (() => void) => {
  const goBack = useCallback(() => {
    router.dismissTo(path);
  }, [path]);
  useSystemBack(goBack);
  return goBack;
};
