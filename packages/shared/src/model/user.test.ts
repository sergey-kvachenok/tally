import { describe, expect, it } from 'vitest';

import { LOCALE } from './constants';
import { DEFAULT_SETTINGS, initialSettings, userSettingsSchema } from './user';

describe('user settings', () => {
  it('start from the defaults of requirements 8 and 2.3, which the row schema accepts', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      theme: 'chalk',
      themeMode: 'system',
      timerSignal: 'vibration',
      weightUnit: 'kg',
      distanceUnit: 'km',
      restTimerEnabled: true,
      defaultRestSec: 90,
    });
    const row = initialSettings(LOCALE.En);
    expect(row).toEqual({ id: 'phone', locale: 'en', ...DEFAULT_SETTINGS });
    expect(userSettingsSchema.safeParse(row).success).toBe(true);
  });

  it('take a default rest of no rest or at least five whole seconds', () => {
    const accepts = (defaultRestSec: number): boolean =>
      userSettingsSchema.shape.defaultRestSec.safeParse(defaultRestSec).success;
    expect([0, 5, 90, 600].map(accepts)).toEqual([true, true, true, true]);
    expect([4, 1, -5, 4.5, 90.5].map(accepts)).toEqual([false, false, false, false, false]);
  });
});
