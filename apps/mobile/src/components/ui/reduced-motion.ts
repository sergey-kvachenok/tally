import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Whether the user asked the phone for less motion; one that does not answer is taken to be asked. */
export const isMotionReduced = (): Promise<boolean> =>
  AccessibilityInfo.isReduceMotionEnabled().catch(() => true);

/** The same for a component, asked when it is mounted; until the answer nothing moves. */
export const useIsMotionReduced = (): boolean => {
  const [isReduced, setReduced] = useState(true);
  useEffect(() => {
    let isGone = false;
    void isMotionReduced().then((answer) => {
      if (!isGone) setReduced(answer);
    });
    return () => {
      isGone = true;
    };
  }, []);
  return isReduced;
};
