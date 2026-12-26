import { act, useEffect } from 'react';

// For `vi.mock('expo-router')`: a screen that leaves the front, with another over it, and comes back.

const focused = new Map<() => () => void, () => void>();

/** What a screen does when it comes to the front, with what it does as it leaves it. */
export const useFocusEffect = (effect: () => () => void): void => {
  useEffect(() => {
    focused.set(effect, effect());
    return () => {
      focused.get(effect)?.();
      focused.delete(effect);
    };
  }, [effect]);
};

export const leaveAndReturn = (): void => {
  act(() => {
    for (const leave of focused.values()) leave();
  });
  act(() => {
    for (const effect of [...focused.keys()]) focused.set(effect, effect());
  });
};
