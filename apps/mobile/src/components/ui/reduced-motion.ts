import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the user asks the phone for less motion, also when they change it meanwhile; null until the
 * phone answers. One that cannot say is taken to be asked.
 */
export const useIsMotionReduced = (): boolean | null => {
  const [isReduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    // A change is newer than the answer to the question asked here.
    let isAnswerOld = false;
    const answer = (isAsked: boolean) => {
      if (!isAnswerOld) setReduced(isAsked);
    };
    const changes = AccessibilityInfo.addEventListener('reduceMotionChanged', (isAsked) => {
      isAnswerOld = true;
      setReduced(isAsked);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(answer, () => {
      answer(true);
    });
    return () => {
      isAnswerOld = true;
      changes.remove();
    };
  }, []);
  return isReduced;
};
