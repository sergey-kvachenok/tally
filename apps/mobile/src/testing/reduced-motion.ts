import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { vi } from 'vitest';

/**
 * Tests only: what the phone says of reduced motion, once a component asks. What it returns changes the
 * setting, as the user does. vi.restoreAllMocks takes it off.
 */
export const setReducedMotion = (isReduced: boolean): ((isReduced: boolean) => void) => {
  const listeners = new Set<(isReduced: boolean) => void>();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(isReduced);
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, listener) => {
    const hear = listener as (isReduced: boolean) => void;
    listeners.add(hear);
    return { remove: () => listeners.delete(hear) };
  });
  return (next) => {
    act(() => {
      for (const listener of listeners) listener(next);
    });
  };
};
