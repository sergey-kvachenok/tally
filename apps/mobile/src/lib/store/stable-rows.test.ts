import { makeSettings } from '@tally/shared/testing';
import { describe, expect, it } from 'vitest';

import { reuseRow } from './stable-rows';

describe('stable rows', () => {
  it('keeps the previous row when every field is identical', () => {
    const previous = makeSettings();
    expect(reuseRow(previous, makeSettings())).toBe(previous);
    expect(reuseRow(previous, makeSettings({ restTimerEnabled: false }))).not.toBe(previous);
    expect(reuseRow(previous, null)).toBeNull();
  });
});
