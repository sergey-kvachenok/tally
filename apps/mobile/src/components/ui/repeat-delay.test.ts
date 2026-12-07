import { describe, expect, it } from 'vitest';

import { repeatDelayMs, STEPPER_REPEAT } from './repeat-delay';

describe('repeatDelayMs', () => {
  it('waits before the first repeat, then accelerates down to the floor', () => {
    expect(repeatDelayMs(0)).toBe(STEPPER_REPEAT.delayMs);
    expect(repeatDelayMs(1)).toBe(STEPPER_REPEAT.intervalMs);
    expect(repeatDelayMs(3)).toBeLessThan(repeatDelayMs(2));
    expect(repeatDelayMs(100)).toBe(STEPPER_REPEAT.minMs);
  });
});
