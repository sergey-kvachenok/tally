import { TAB } from '@tally/shared/model';
import { describe, expect, it } from 'vitest';

import { screenNameOf } from './screen-name';

describe('screenNameOf', () => {
  it('names tabs and stacks from the route builders', () => {
    expect(screenNameOf('/today')).toBe(TAB.Today);
    expect(screenNameOf('/(tabs)/progress')).toBe(TAB.Progress);
    expect(screenNameOf('/workout/00000000-0000-4000-8000-000000000010')).toBe('workout');
    expect(screenNameOf('/settings')).toBe('settings');
  });

  it('answers null for a route the builders do not know', () => {
    expect(screenNameOf('/')).toBeNull();
    expect(screenNameOf('/unknown')).toBeNull();
  });
});
