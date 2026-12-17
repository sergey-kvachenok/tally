import { describe, expect, it } from 'vitest';

import { TEST_ID } from '../testing/ids';
import { LOCALE } from './constants';
import { DEFAULT_SETTINGS, userSettingsSchema } from './user';

describe('user settings', () => {
  it('start from defaults the row schema accepts', () => {
    const row = { userId: TEST_ID.User, locale: LOCALE.En, ...DEFAULT_SETTINGS };
    expect(userSettingsSchema.safeParse(row).success).toBe(true);
  });

  it('take a default rest of no rest or at least five whole seconds', () => {
    const accepts = (defaultRestSec: number): boolean =>
      userSettingsSchema.shape.defaultRestSec.safeParse(defaultRestSec).success;
    expect([0, 5, 90, 600].map(accepts)).toEqual([true, true, true, true]);
    expect([4, 1, -5, 4.5, 90.5].map(accepts)).toEqual([false, false, false, false, false]);
  });
});
